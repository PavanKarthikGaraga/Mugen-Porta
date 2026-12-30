import pool from '@/lib/db';
import { ensureAssignmentSubmissionStatusColumns, ensureSamamTaskTables } from '@/lib/dbMigrate';
import { getLeadClubIds } from '@/lib/leadScope';
import { LEVEL_ERROR, normalizeLevel, resolveLevel, type ResolvedLevel } from '@/lib/samamLevels';
import { PREVIOUS_POINTS_TABLE, SAMAM_TASK_LEVELS, UNDONE_BY_MIGRATION } from '@/lib/samamTaskRules.mjs';

/** Server-side rules for SAMAM Tasks, shared by the routes in app/api/samam-tasks. */

export const MAX_TITLE = 200;
export const MAX_DESCRIPTION = 5000;

export interface LevelRule { open: boolean; points: number | null; maxTasks: number | null }

export const levelRule = (level: string): LevelRule =>
    (SAMAM_TASK_LEVELS as Record<string, LevelRule>)[level] ?? { open: false, points: null, maxTasks: null };

/** "YYYY-MM-DD HH:MM:SS" in Indian time, whatever the server's timezone is. */
export const nowInIndia = () => new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 19).replace('T', ' ');

/**
 * Column list for a task. Dates come back as "YYYY-MM-DDTHH:MM" text: they are
 * Indian wall-clock times, and a JS Date would shift them with the timezone.
 */
export const TASK_COLUMNS = `
    t.id, t.club_id, t.level, t.title, t.description, t.source_activity_code,
    DATE_FORMAT(t.opens_at, '%Y-%m-%dT%H:%i') AS opens_at,
    DATE_FORMAT(t.due_at, '%Y-%m-%dT%H:%i') AS due_at`;

/** Clubs whose tasks this person may manage: null means every club (admin). */
export async function manageableClubs(user: { role: string; username: string }): Promise<string[] | null> {
    return user.role === 'admin' ? null : getLeadClubIds(user.username);
}

export const canManageClub = (clubs: string[] | null, clubId: string) => clubs === null || clubs.includes(String(clubId));

/** A student's current points and the level they give. */
export async function studentLevel(username: string): Promise<ResolvedLevel & { points: number }> {
    const [rows]: any = await pool.execute(
        'SELECT COALESCE(SUM(credits), 0) AS points FROM sdc_transactions WHERE username = ?', [username]
    );
    const points = Number(rows[0]?.points) || 0;
    return { points, ...resolveLevel(points) };
}

export interface TaskInput { level: string; title: string; description: string | null; opens_at: string | null; due_at: string | null }

const DATE_TIME = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})(:\d{2})?$/;

function readDateTime(value: unknown): string | null | undefined {
    if (value === null || value === undefined || value === '') return null;
    const m = typeof value === 'string' ? value.trim().match(DATE_TIME) : null;
    if (!m || Number.isNaN(Date.parse(`${m[1]}T${m[2]}:00Z`))) return undefined;
    // Rejects dates JavaScript would roll over, such as 31 February.
    if (new Date(`${m[1]}T${m[2]}:00Z`).toISOString().slice(0, 10) !== m[1]) return undefined;
    return `${m[1]} ${m[2]}:00`;
}

/** Checks a submitted task form. Points are never read from it: they come from the level. */
export function readTaskInput(body: any): { input: TaskInput } | { field: string; error: string } {
    const level = normalizeLevel(body?.level);
    if (!level) return { field: 'level', error: LEVEL_ERROR };
    const title = typeof body?.title === 'string' ? body.title.replace(/\s+/g, ' ').trim() : '';
    if (!title) return { field: 'title', error: 'Enter a title.' };
    if (title.length > MAX_TITLE) return { field: 'title', error: `Keep the title under ${MAX_TITLE} characters.` };
    const description = typeof body?.description === 'string' ? body.description.trim() : '';
    if (description.length > MAX_DESCRIPTION) return { field: 'description', error: `Keep the description under ${MAX_DESCRIPTION} characters.` };
    const opens_at = readDateTime(body?.opens_at);
    if (opens_at === undefined) return { field: 'opens_at', error: 'Enter a valid opening date and time.' };
    const due_at = readDateTime(body?.due_at);
    if (due_at === undefined) return { field: 'due_at', error: 'Enter a valid deadline.' };
    if (opens_at && due_at && due_at <= opens_at) return { field: 'due_at', error: 'The deadline must be after the opening time.' };
    return { input: { level, title, description: description || null, opens_at, due_at } };
}

/**
 * Call inside a transaction before adding a task to a level. Locks the club row
 * so two people saving at once can't both take the last place.
 *
 * It must come before any plain SELECT in that transaction: MySQL fixes what a
 * transaction can see at its first plain read, so counting after an earlier one
 * would miss tasks added while this waited for the lock.
 * Returns an error message when the level is full or the club doesn't exist.
 */
export async function levelFullError(connection: any, clubId: string, level: string): Promise<string | null> {
    const [club]: any = await connection.query('SELECT id FROM clubs WHERE id = ? FOR UPDATE', [clubId]);
    if (!club.length) return 'Club not found.';
    const { maxTasks } = levelRule(level);
    if (maxTasks === null) return null;
    const [rows]: any = await connection.query(
        'SELECT COUNT(*) AS n FROM samam_tasks WHERE club_id = ? AND level = ? AND deleted_at IS NULL', [clubId, level]
    );
    return Number(rows[0].n) >= maxTasks
        ? `This club already has ${maxTasks} ${level} tasks, which is the limit. Remove one first.`
        : null;
}

export async function ensureTables() {
    await ensureSamamTaskTables();
    await ensureAssignmentSubmissionStatusColumns();
}

/** File links students may submit: our own uploads, or a secure link. */
export function isAcceptableFileUrl(url: unknown): url is string {
    return typeof url === 'string' && url.length > 0 && url.length <= 500 && (url.startsWith('/uploads/') || /^https:\/\//i.test(url));
}

/**
 * Hides an activity-task submission that now lives in SAMAM Tasks, so nobody
 * reviews it twice. For queries over activity_assignment_submissions `s`.
 */
export const NOT_MOVED_SUBMISSION = `NOT EXISTS (
    SELECT 1 FROM samam_task_submissions mts JOIN samam_tasks mt ON mt.id = mts.task_id
    WHERE mts.source_submission_id = s.id AND NOT (mt.deleted_by <=> '${UNDONE_BY_MIGRATION}'))`;

/** Whether this activity's tasks were moved to SAMAM Tasks for the student's club. */
export async function tasksMovedFor(activityCode: string, username: string): Promise<boolean> {
    await ensureSamamTaskTables();
    const [rows]: any = await pool.execute(
        `SELECT 1 FROM samam_tasks t JOIN students st ON st.clubId = t.club_id
         WHERE t.source_activity_code = ? AND st.username = ? AND NOT (t.deleted_by <=> '${UNDONE_BY_MIGRATION}') LIMIT 1`,
        [activityCode, username]
    );
    return rows.length > 0;
}

export interface PreviousPoints { total: number; history: { date: string | null; activity: string; domain: string | null; credits: number }[] }

/**
 * Points from before SAMAM restarted, kept in their own table. Zero until the
 * restart script has run, because the table doesn't exist before that.
 */
export async function previousPoints(username: string): Promise<PreviousPoints> {
    try {
        const [totals]: any = await pool.execute(
            `SELECT COALESCE(SUM(credits), 0) AS total FROM ${PREVIOUS_POINTS_TABLE} WHERE username = ?`, [username]
        );
        const [rows]: any = await pool.execute(
            `SELECT credits, domain, description, category, granted_at FROM ${PREVIOUS_POINTS_TABLE}
             WHERE username = ? ORDER BY granted_at DESC, id DESC`, [username]
        );
        return {
            total: Number(totals[0]?.total) || 0,
            history: rows.map((r: any) => ({
                date: r.granted_at ? new Date(r.granted_at).toISOString() : null,
                activity: r.description || r.category || 'Points awarded',
                domain: r.domain ?? null,
                credits: Number(r.credits),
            })),
        };
    } catch (e: any) {
        if (e.code === 'ER_NO_SUCH_TABLE') return { total: 0, history: [] };
        throw e;
    }
}
