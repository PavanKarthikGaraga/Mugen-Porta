#!/usr/bin/env node
/**
 * SAMAM restart: a one-time data change, run by hand. Nothing in the app or the
 * deploy runs it.
 *
 *   node scripts/samam-restart.mjs plan                     shows what would change, writes nothing
 *   node scripts/samam-restart.mjs apply --confirm=<db>     does it
 *   node scripts/samam-restart.mjs undo  --confirm=<db>     puts it back
 *
 * <db> is the database name, typed out so the wrong one can't be changed by
 * accident. Add --only=points or --only=tasks to do one half.
 *
 * points  Every row of the points ledger moves to sdc_transactions_previous, so
 *         every student's total becomes 0 and their old points stay on record.
 * tasks   Upcoming activities that have a SAMAM level become SAMAM Tasks at that
 *         level. Activities with no level, or already over, are not touched.
 *
 * Running apply twice is safe: the second run finds the first and does nothing
 * to it. Points earned after the restart are never archived or removed.
 *
 * Connection settings come from .env (or the environment), like the app.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';
import {
    CREATE_SAMAM_TASKS, CREATE_SAMAM_TASK_SUBMISSIONS, MOVED_TO_TASKS, PREVIOUS_POINTS_TABLE, SAMAM_TASK_LEVELS, UNDONE_BY_MIGRATION,
} from '../src/lib/samamTaskRules.mjs';

const LEDGER = 'sdc_transactions';

const CREATE_RESTART_LOG = `
    CREATE TABLE IF NOT EXISTS samam_restart_log (
        step       VARCHAR(20) PRIMARY KEY,
        applied_at DATETIME    DEFAULT NULL,
        rows_moved INT         NOT NULL DEFAULT 0,
        points     DECIMAL(20,2) NOT NULL DEFAULT 0,
        undone_at  DATETIME    DEFAULT NULL
    )
`;

/** One row per moved activity: what to restore on undo. */
const CREATE_MOVE_LOG = `
    CREATE TABLE IF NOT EXISTS samam_task_moves (
        activity_code          VARCHAR(50) PRIMARY KEY,
        prev_registration_open TINYINT     DEFAULT NULL,
        prev_approval_status   VARCHAR(20) DEFAULT NULL,
        new_approval_status    VARCHAR(20) DEFAULT NULL,
        moved_at               DATETIME    NOT NULL,
        undone_at              DATETIME    DEFAULT NULL
    )
`;

// ── Setup ──────────────────────────────────────────────────────────────────

const [command = 'plan', ...flags] = process.argv.slice(2);
const flag = name => flags.find(f => f.startsWith(`--${name}=`))?.slice(name.length + 3);
const only = flag('only');
const wants = step => !only || only === step;

function fail(message) {
    console.error(`\nStopped: ${message}`);
    process.exit(1);
}

if (!['plan', 'apply', 'undo'].includes(command)) fail('use plan, apply or undo.');
if (only && !['points', 'tasks'].includes(only)) fail('--only must be points or tasks.');
if (flags.some(f => !/^--(only|confirm)=/.test(f))) fail(`unknown option in: ${flags.join(' ')}`);

/** Reads .env without overriding what is already set, as Next does. */
function loadEnv() {
    const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
    for (const name of ['.env.production.local', '.env.local', '.env.production', '.env']) {
        const file = path.join(root, name);
        if (!fs.existsSync(file)) continue;
        for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
            const m = line.match(/^\s*(?:export\s+)?(DB_\w+)\s*=\s*(.*?)\s*$/);
            if (!m || process.env[m[1]] !== undefined) continue;
            const quoted = m[2].match(/^(['"])(.*)\1$/);
            process.env[m[1]] = quoted ? quoted[2] : m[2].replace(/\s+#.*$/, '');
        }
    }
}
loadEnv();

const db = await mysql.createConnection({
    host: process.env.DB_HOST, user: process.env.DB_USER, password: process.env.DB_PASSWORD, database: process.env.DB_NAME,
    dateStrings: true, supportBigNumbers: true,
});

const query = async (sql, params = []) => (await db.query(sql, params))[0];
const exists = async table => (await query('SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?', [table])).length > 0;
const columnsOf = async table => (await query(
    'SELECT COLUMN_NAME AS c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? ORDER BY ORDINAL_POSITION', [table]
)).map(r => r.c);
const india = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 19).replace('T', ' ');
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

async function inTransaction(work) {
    await db.beginTransaction();
    try {
        const result = await work();
        await db.commit();
        return result;
    } catch (e) {
        await db.rollback();
        throw e;
    }
}

// ── Points ─────────────────────────────────────────────────────────────────

async function pointsState() {
    const [log] = await exists('samam_restart_log') ? await query("SELECT * FROM samam_restart_log WHERE step = 'points'") : [];
    return { done: !!log?.applied_at && !log.undone_at, log };
}

const ledgerTotals = async table => (await query(`SELECT COUNT(*) AS n, COUNT(DISTINCT username) AS students, COALESCE(SUM(credits), 0) AS points FROM ${table}`))[0];

async function planPoints() {
    const { done, log } = await pointsState();
    if (done) return console.log(`Points: already restarted on ${log.applied_at}. Nothing to do.`);
    const t = await ledgerTotals(LEDGER);
    console.log(`Points: ${count(t.n, 'row')} worth ${Number(t.points)} points, for ${count(t.students, 'student')}, will move to "${PREVIOUS_POINTS_TABLE}". Everyone starts from 0.`);
}

async function applyPoints() {
    // Rows that disappear with the ledger rows, or extra writes, would make the
    // move impossible to undo exactly.
    const refs = await query('SELECT TABLE_NAME AS t FROM information_schema.KEY_COLUMN_USAGE WHERE REFERENCED_TABLE_SCHEMA = DATABASE() AND REFERENCED_TABLE_NAME = ?', [LEDGER]);
    if (refs.length) fail(`other tables point at ${LEDGER} (${refs.map(r => r.t).join(', ')}). Nothing was changed.`);
    const triggers = await query('SELECT TRIGGER_NAME AS t FROM information_schema.TRIGGERS WHERE EVENT_OBJECT_SCHEMA = DATABASE() AND EVENT_OBJECT_TABLE = ?', [LEDGER]);
    if (triggers.length) fail(`${LEDGER} has triggers (${triggers.map(r => r.t).join(', ')}). Nothing was changed.`);

    // Creating tables commits on its own, so it happens before the transaction.
    await query(CREATE_RESTART_LOG);
    await query(`CREATE TABLE IF NOT EXISTS ${PREVIOUS_POINTS_TABLE} LIKE ${LEDGER}`);
    const columns = await columnsOf(LEDGER);
    if (columns.join() !== (await columnsOf(PREVIOUS_POINTS_TABLE)).join()) fail(`${PREVIOUS_POINTS_TABLE} has different columns from ${LEDGER}. Nothing was changed.`);
    const list = columns.map(c => `\`${c}\``).join(', ');
    await query("INSERT IGNORE INTO samam_restart_log (step) VALUES ('points')");

    await inTransaction(async () => {
        const [log] = await query("SELECT * FROM samam_restart_log WHERE step = 'points' FOR UPDATE");
        if (log.applied_at && !log.undone_at) return console.log(`Points: already restarted on ${log.applied_at}. Nothing changed.`);
        // Locked before anything is counted, so no award can slip in between.
        await query(`SELECT id FROM ${LEDGER} FOR UPDATE`);
        if ((await ledgerTotals(PREVIOUS_POINTS_TABLE)).n > 0) throw new Error(`${PREVIOUS_POINTS_TABLE} already has rows, but no restart is recorded.`);

        const before = await ledgerTotals(LEDGER);
        await query(`INSERT INTO ${PREVIOUS_POINTS_TABLE} (${list}) SELECT ${list} FROM ${LEDGER}`);
        const saved = await ledgerTotals(PREVIOUS_POINTS_TABLE);
        if (saved.n !== before.n || Number(saved.points) !== Number(before.points)) throw new Error('the saved copy does not match the ledger.');
        // Only rows that were saved are removed.
        const removed = await query(`DELETE l FROM ${LEDGER} l JOIN ${PREVIOUS_POINTS_TABLE} p ON p.id = l.id`);
        if (removed.affectedRows !== before.n) throw new Error('the number of removed rows does not match the saved copy.');
        await query("UPDATE samam_restart_log SET applied_at = ?, undone_at = NULL, rows_moved = ?, points = ? WHERE step = 'points'", [india(), before.n, before.points]);
        console.log(`Points: saved ${count(before.n, 'row')} (${Number(before.points)} points, ${count(before.students, 'student')}) and set everyone to 0.`);
    });
}

async function undoPoints() {
    const { done } = await pointsState();
    if (!done) return console.log('Points: no restart to undo.');
    const columns = await columnsOf(LEDGER);
    const list = cols => cols.map(c => `\`${c}\``).join(', ');
    const withoutId = list(columns.filter(c => c !== 'id'));
    await inTransaction(async () => {
        await query("SELECT * FROM samam_restart_log WHERE step = 'points' FOR UPDATE");
        const saved = await ledgerTotals(PREVIOUS_POINTS_TABLE);
        // A row keeps its id unless a newer row took it meanwhile.
        const clash = `EXISTS (SELECT 1 FROM (SELECT id FROM ${LEDGER}) l WHERE l.id = p.id)`;
        const [{ n: clashes }] = await query(`SELECT COUNT(*) AS n FROM ${PREVIOUS_POINTS_TABLE} p WHERE ${clash}`);
        const taken = clashes ? (await query(`SELECT p.id FROM ${PREVIOUS_POINTS_TABLE} p WHERE ${clash}`)).map(r => r.id) : [0];
        const kept = await query(`INSERT INTO ${LEDGER} (${list(columns)}) SELECT ${list(columns)} FROM ${PREVIOUS_POINTS_TABLE} WHERE id NOT IN (?)`, [taken]);
        const renumbered = await query(`INSERT INTO ${LEDGER} (${withoutId}) SELECT ${withoutId} FROM ${PREVIOUS_POINTS_TABLE} WHERE id IN (?)`, [taken]);
        if (kept.affectedRows + renumbered.affectedRows !== saved.n) throw new Error('not every saved row could be put back.');
        await query(`DELETE FROM ${PREVIOUS_POINTS_TABLE}`);
        await query("UPDATE samam_restart_log SET undone_at = ? WHERE step = 'points'", [india()]);
        console.log(`Points: put back ${count(saved.n, 'row')} (${Number(saved.points)} points). Points earned since the restart were kept as well.`);
    });
}

// ── Tasks ──────────────────────────────────────────────────────────────────

const levelNames = Object.keys(SAMAM_TASK_LEVELS);
const json = value => {
    if (typeof value !== 'string') return Array.isArray(value) ? value : [];
    try { const v = JSON.parse(value); return Array.isArray(v) ? v : []; } catch { return []; }
};
const time = (value, fallback) => (/^\d{2}:\d{2}/.test(value ?? '') ? value.slice(0, 5) : fallback);
const date = value => (/^\d{4}-\d{2}-\d{2}/.test(value ?? '') ? value.slice(0, 10) : null);

/** The tasks one activity turns into: its own tasks, or itself if it has none. */
function tasksOf(activity) {
    const own = json(activity.assignments).filter(a => String(a?.title ?? '').trim() || String(a?.description ?? '').trim());
    if (own.length) {
        const ids = new Set();
        return own.map((a, i) => {
            let sourceId = String(a.id ?? `row-${i + 1}`).slice(0, 50);
            if (ids.has(sourceId)) sourceId = `row-${i + 1}`;
            ids.add(sourceId);
            const opens = date(a.startDate), due = date(a.endDate) ?? date(a.dueDate);
            return {
                sourceId,
                title: (String(a.title ?? '').trim() || activity.title).slice(0, 200),
                description: String(a.description ?? '').trim() || null,
                opens_at: opens && `${opens} ${time(a.startTime, '00:00')}:00`,
                due_at: due && `${due} ${time(a.endTime, '23:59')}:00`,
            };
        });
    }
    const when = [date(activity.activity_date), [time(activity.start_time), time(activity.end_time)].filter(Boolean).join(' to ')].filter(Boolean).join(', ');
    return [{
        sourceId: 'activity',
        title: String(activity.title).slice(0, 200),
        description: [activity.description, when && `When: ${when}`, activity.venue && `Venue: ${activity.venue}`].filter(Boolean).join('\n') || null,
        opens_at: null,
        due_at: `${date(activity.activity_date)} 23:59:00`,
    }];
}

/** Works out every move without changing anything. */
async function planMoves() {
    const columns = await columnsOf('activity_catalogue');
    if (!columns.includes('samam_level')) return { moves: [], left: [] };
    const today = india().slice(0, 10);
    const hasMoves = await exists('samam_task_moves');
    const hasTasks = await exists('samam_tasks');

    const activities = await query(`
        SELECT ac.code, ac.title, ac.description, ac.category, ac.samam_level, ac.assignments, ac.approval_status, ac.registration_open, ac.status,
               ac.activity_date, ac.start_time, ac.end_time, ac.venue,
               (SELECT COUNT(*) FROM activity_enrollments ae WHERE ae.activity_code = ac.code) AS enrolled,
               (SELECT COUNT(*) FROM activity_enrollments ae WHERE ae.activity_code = ac.code AND ae.attendance_marked = 1) AS attended
        FROM activity_catalogue ac
        WHERE ac.samam_level IS NOT NULL AND ac.samam_level <> ''
          ${hasMoves ? 'AND NOT EXISTS (SELECT 1 FROM samam_task_moves m WHERE m.activity_code = ac.code AND m.undone_at IS NULL)' : ''}
        ORDER BY ac.activity_date, ac.id`);

    // Clubs of each activity: its own mappings, else its category's club.
    const clubs = new Map();
    const addClub = (key, id) => clubs.set(key, [...new Set([...(clubs.get(key) ?? []), String(id)])]);
    const clubRows = await query('SELECT id, name FROM clubs');
    const known = new Map(clubRows.map(c => [String(c.id), c.name]));
    for (const m of await query('SELECT club_id, activity_code FROM club_activity_mappings')) if (known.has(String(m.club_id))) addClub(`code:${m.activity_code}`, m.club_id);
    if (await exists('club_category_mappings')) for (const m of await query('SELECT club_id, category FROM club_category_mappings')) if (known.has(String(m.club_id))) addClub(`cat:${m.category}`, m.club_id);
    for (const c of clubRows) if (!clubs.has(`cat:${c.name}`)) addClub(`cat:${c.name}`, c.id);

    const used = new Map();
    const usedKey = (club, level) => `${club}|${level}`;
    if (hasTasks) for (const r of await query('SELECT club_id, level, COUNT(*) AS n FROM samam_tasks WHERE deleted_at IS NULL GROUP BY club_id, level')) used.set(usedKey(r.club_id, r.level), Number(r.n));

    const moves = [], left = [];
    for (const a of activities) {
        const level = levelNames.find(n => n.toLowerCase() === String(a.samam_level).trim().toLowerCase());
        const day = date(a.activity_date);
        const over = a.status === 'completed' || a.approval_status === 'completed' || Number(a.attended) > 0 || (day && day < today);
        if (!level || over) continue; // past activities stay exactly as they are
        const leave = reason => left.push({ code: a.code, title: a.title, level, reason });
        if (!day) { leave('it has no date, so it is not clear that it is upcoming'); continue; }
        if (['rejected', 'pending_approval'].includes(a.approval_status)) { leave(`it is ${a.approval_status === 'rejected' ? 'rejected' : 'waiting for approval'}`); continue; }
        const owners = clubs.get(`code:${a.code}`) ?? clubs.get(`cat:${a.category}`) ?? [];
        if (!owners.length) { leave('no club is mapped to it'); continue; }
        const tasks = tasksOf(a);
        const max = SAMAM_TASK_LEVELS[level].maxTasks;
        const full = max === null ? undefined : owners.find(c => (used.get(usedKey(c, level)) ?? 0) + tasks.length > max);
        if (full) { leave(`${known.get(full)} would go over ${max} ${level} tasks`); continue; }
        for (const c of owners) used.set(usedKey(c, level), (used.get(usedKey(c, level)) ?? 0) + tasks.length);
        moves.push({ activity: a, level, owners, ownerNames: owners.map(c => known.get(c)), tasks, enrolled: Number(a.enrolled) });
    }
    return { moves, left };
}

async function planTasks() {
    const { moves, left } = await planMoves();
    const total = moves.reduce((n, m) => n + m.tasks.length * m.owners.length, 0);
    console.log(`Tasks: ${count(moves.length, 'activity', 'activities')} will become ${count(total, 'SAMAM task')}.`);
    for (const m of moves) {
        console.log(`  ${m.activity.code}  ${m.level}  ${m.ownerNames.join(' + ')}: ${m.tasks.map(t => t.title).join(' | ')}`
            + (m.enrolled ? `\n      ${count(m.enrolled, 'student')} enrolled: the activity stays for them and for staff, but closes to new enrolments.` : ''));
    }
    if (left.length) {
        console.log(`\n  ${count(left.length, 'upcoming activity', 'upcoming activities')} with a level will be left in Activities:`);
        for (const l of left) console.log(`  ${l.code}  ${l.level}  ${l.title}: ${l.reason}.`);
    }
    return { moves, left };
}

async function applyTasks() {
    await query(CREATE_SAMAM_TASKS);
    await query(CREATE_SAMAM_TASK_SUBMISSIONS);
    await query(CREATE_MOVE_LOG);
    const hasSubmissions = await exists('activity_assignment_submissions');
    const reviewed = hasSubmissions && (await columnsOf('activity_assignment_submissions')).includes('status');

    await inTransaction(async () => {
        // The same lock the app takes when a task is added, so limits hold.
        await query('SELECT id FROM clubs FOR UPDATE');
        const { moves, left } = await planMoves();
        let tasks = 0, submissions = 0;
        for (const { activity: a, level, owners, tasks: list, enrolled } of moves) {
            for (const club of owners) {
                for (const t of list) {
                    // The unique source key also brings back tasks an earlier undo took away.
                    await query(
                        `INSERT INTO samam_tasks (club_id, level, title, description, opens_at, due_at, created_by, source_activity_code, source_assignment_id)
                         VALUES (?, ?, ?, ?, ?, ?, 'migration', ?, ?)
                         ON DUPLICATE KEY UPDATE deleted_at = IF(deleted_by = '${UNDONE_BY_MIGRATION}', NULL, deleted_at), deleted_by = IF(deleted_by = '${UNDONE_BY_MIGRATION}', NULL, deleted_by)`,
                        [club, level, t.title, t.description, t.opens_at, t.due_at, a.code, t.sourceId]
                    );
                    tasks++;
                    if (!hasSubmissions) continue;
                    // Work already handed in comes along for the club's own students. Approved work
                    // goes back to waiting: approving it on the new page is what awards the points.
                    const copied = await query(
                        `INSERT IGNORE INTO samam_task_submissions (task_id, username, file_url, file_name, status, reason, submitted_at, source_submission_id)
                         SELECT t.id, s.username, s.file_url, s.file_name,
                                ${reviewed ? "IF(s.status = 'rejected', 'rejected', 'pending'), IF(s.status = 'rejected', s.reason, NULL)" : "'pending', NULL"},
                                s.submitted_at, s.id
                         FROM activity_assignment_submissions s
                         JOIN students st ON st.username = s.username AND st.clubId = ?
                         JOIN samam_tasks t ON t.club_id = ? AND t.source_activity_code = s.activity_code AND t.source_assignment_id = s.assignment_id
                         WHERE s.activity_code = ? AND s.assignment_id = ?`,
                        [club, club, a.code, t.sourceId]
                    );
                    submissions += copied.affectedRows;
                }
            }
            // Nobody enrolled: it leaves Activities. Otherwise it stays for the enrolled
            // students, attendance and reports, and only closes to new enrolments.
            const status = enrolled ? a.approval_status : MOVED_TO_TASKS;
            await query(
                `INSERT INTO samam_task_moves (activity_code, prev_registration_open, prev_approval_status, new_approval_status, moved_at) VALUES (?, ?, ?, ?, ?)
                 ON DUPLICATE KEY UPDATE prev_registration_open = VALUES(prev_registration_open), prev_approval_status = VALUES(prev_approval_status),
                                         new_approval_status = VALUES(new_approval_status), moved_at = VALUES(moved_at), undone_at = NULL`,
                [a.code, a.registration_open, a.approval_status, status, india()]
            );
            await query('UPDATE activity_catalogue SET registration_open = 0, approval_status = ? WHERE code = ?', [status, a.code]);
        }
        console.log(`Tasks: moved ${count(moves.length, 'activity', 'activities')} into ${count(tasks, 'SAMAM task')}, with ${count(submissions, 'submission')}.`);
        for (const l of left) console.log(`  Left in Activities: ${l.code} (${l.level}), because ${l.reason}.`);
    });
}

async function undoTasks() {
    if (!await exists('samam_task_moves')) return console.log('Tasks: nothing to undo.');
    await inTransaction(async () => {
        const moves = await query('SELECT * FROM samam_task_moves WHERE undone_at IS NULL FOR UPDATE');
        for (const m of moves) {
            // Kept, only hidden: a second apply brings them back with any new submissions.
            await query('UPDATE samam_tasks SET deleted_at = ?, deleted_by = ? WHERE source_activity_code = ? AND deleted_at IS NULL', [india(), UNDONE_BY_MIGRATION, m.activity_code]);
            await query('UPDATE activity_catalogue SET registration_open = ?, approval_status = ? WHERE code = ?', [m.prev_registration_open, m.prev_approval_status, m.activity_code]);
            await query('UPDATE samam_task_moves SET undone_at = ? WHERE activity_code = ?', [india(), m.activity_code]);
        }
        console.log(`Tasks: put back ${count(moves.length, 'activity', 'activities')} and took their tasks off the SAMAM Tasks page.`);
    });
}

// ── Run ────────────────────────────────────────────────────────────────────

try {
    const [{ name }] = await query('SELECT DATABASE() AS name');
    console.log(`Database: ${name}\n`);
    if (command !== 'plan' && flag('confirm') !== name) fail(`this changes live data. Run it again with --confirm=${name} if that is the right database.`);

    if (command === 'plan') {
        if (wants('points')) await planPoints();
        if (wants('tasks')) await planTasks();
        console.log('\nNothing was changed.');
    } else if (command === 'apply') {
        // The columns the app adds to older databases on first use.
        if (wants('tasks') && !(await columnsOf('activity_catalogue')).includes('samam_level')) fail('open the Activities page of the updated app once first, so its columns exist.');
        if (wants('points')) await applyPoints();
        if (wants('tasks')) await applyTasks();
    } else {
        if (wants('tasks')) await undoTasks();
        if (wants('points')) await undoPoints();
    }
} catch (e) {
    console.error(`\nFailed, and the step in progress was rolled back: ${e.message}`);
    process.exitCode = 1;
} finally {
    await db.end();
}
