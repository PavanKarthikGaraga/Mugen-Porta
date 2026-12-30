import { NextResponse } from 'next/server';
import pool from '@/lib/db';
import { requireAuth, safeMessage } from '@/lib/apiSecurity';
import { LEVEL_NAMES } from '@/lib/samamLevels';
import {
    TASK_COLUMNS, canManageClub, ensureTables, levelFullError, levelRule, manageableClubs, nowInIndia, readTaskInput, studentLevel,
} from '@/lib/samamTasks';

export const dynamic = 'force-dynamic';

async function forStudent(username: string) {
    const [students]: any = await pool.execute(
        'SELECT s.clubId, c.name AS clubName FROM students s LEFT JOIN clubs c ON c.id = s.clubId WHERE s.username = ?', [username]
    );
    const clubId = students[0]?.clubId ?? null;
    const current = await studentLevel(username);
    const currentIndex = LEVEL_NAMES.indexOf(current.level);

    // Only the student's own level is ever read from the database, and only
    // when that level is open. Other levels carry no task details at all.
    let tasks: any[] = [];
    if (clubId && levelRule(current.level).open) {
        const [rows]: any = await pool.execute(
            `SELECT ${TASK_COLUMNS}, ts.status, ts.reason, ts.file_url, ts.file_name, ts.points_awarded,
                    DATE_FORMAT(ts.submitted_at, '%Y-%m-%dT%H:%i') AS submitted_at
             FROM samam_tasks t
             LEFT JOIN samam_task_submissions ts ON ts.task_id = t.id AND ts.username = ?
             WHERE t.club_id = ? AND t.level = ? AND t.deleted_at IS NULL
             ORDER BY t.id`,
            [username, clubId, current.level]
        );
        tasks = rows.map(({ status, reason, file_url, file_name, points_awarded, submitted_at, source_activity_code: _source, ...t }: any) => ({
            ...t,
            points: levelRule(t.level).points,
            submission: status ? { status, reason, file_url, file_name, points_awarded, submitted_at } : null,
        }));
    }

    return {
        role: 'student',
        now: nowInIndia(),
        clubName: students[0]?.clubName ?? null,
        points: current.points,
        level: current.level,
        nextLevel: current.nextLevel,
        nextLevelAt: current.nextLevelAt,
        levels: LEVEL_NAMES.map((name, i) => ({
            name,
            points: levelRule(name).points,
            state: i === currentIndex && levelRule(name).open ? 'current' : i < currentIndex ? 'passed' : 'locked',
        })),
        tasks,
    };
}

// GET /api/samam-tasks
//   student     their own club's tasks for their current level only
//   lead        every level, for the clubs they lead
//   admin       every level; ?club=<id> picks the club
export async function GET(request: Request) {
    const auth = await requireAuth(['student', 'lead', 'admin']);
    if (auth.response) return auth.response;

    try {
        await ensureTables();
        if (auth.user.role === 'student') return NextResponse.json(await forStudent(auth.user.username));

        const scope = await manageableClubs(auth.user);
        if (scope !== null && scope.length === 0) return NextResponse.json({ role: auth.user.role, clubs: [], levels: [], tasks: [] });

        const [clubs]: any = await pool.execute(
            `SELECT c.id, c.name, c.domain,
                    (SELECT COUNT(*) FROM samam_tasks t WHERE t.club_id = c.id AND t.deleted_at IS NULL) AS taskCount,
                    (SELECT COUNT(*) FROM samam_task_submissions ts JOIN samam_tasks t ON t.id = ts.task_id
                     WHERE t.club_id = c.id AND ts.status = 'pending') AS pendingCount
             FROM clubs c ${scope ? `WHERE c.id IN (${scope.map(() => '?').join(',')})` : ''}
             ORDER BY c.domain, c.name`,
            scope ?? []
        );

        const clubId = new URL(request.url).searchParams.get('club');
        if (clubId && !canManageClub(scope, clubId)) return NextResponse.json({ error: 'This is not your club' }, { status: 403 });

        const params = clubId ? [clubId] : scope ?? [];
        const [tasks]: any = await pool.execute(
            `SELECT ${TASK_COLUMNS},
                    COUNT(ts.id) AS submissions,
                    COALESCE(SUM(ts.status = 'pending'), 0) AS pending,
                    COALESCE(SUM(ts.status = 'approved'), 0) AS approved
             FROM samam_tasks t LEFT JOIN samam_task_submissions ts ON ts.task_id = t.id
             WHERE t.deleted_at IS NULL ${params.length ? `AND t.club_id IN (${params.map(() => '?').join(',')})` : ''}
             GROUP BY t.id ORDER BY t.id`,
            params
        );

        return NextResponse.json({
            role: auth.user.role,
            clubs: clubs.map((c: any) => ({ ...c, taskCount: Number(c.taskCount), pendingCount: Number(c.pendingCount) })),
            levels: LEVEL_NAMES.map(name => ({ name, ...levelRule(name) })),
            tasks: tasks.map((t: any) => ({
                ...t, points: levelRule(t.level).points,
                submissions: Number(t.submissions), pending: Number(t.pending), approved: Number(t.approved),
            })),
        });
    } catch (error: any) {
        console.error('SAMAM tasks list error:', error);
        return NextResponse.json({ error: safeMessage(error, 'Failed to load SAMAM tasks') }, { status: 500 });
    }
}

// POST /api/samam-tasks — add a task to a club (its lead, or an admin).
export async function POST(request: Request) {
    const auth = await requireAuth(['lead', 'admin']);
    if (auth.response) return auth.response;

    try {
        const body = await request.json().catch(() => ({}));
        const clubId = typeof body?.club_id === 'string' ? body.club_id : '';
        if (!clubId) return NextResponse.json({ field: 'club_id', error: 'Choose a club.' }, { status: 400 });
        if (!canManageClub(await manageableClubs(auth.user), clubId)) {
            return NextResponse.json({ error: 'You can only add tasks for your own club' }, { status: 403 });
        }
        const checked = readTaskInput(body);
        if ('error' in checked) return NextResponse.json(checked, { status: 400 });
        const { level, title, description, opens_at, due_at } = checked.input;

        await ensureTables();
        const connection = await pool.getConnection();
        try {
            await connection.beginTransaction();
            const problem = await levelFullError(connection, clubId, level);
            if (problem) {
                await connection.rollback();
                return NextResponse.json({ field: 'level', error: problem }, { status: 409 });
            }
            const [result]: any = await connection.query(
                `INSERT INTO samam_tasks (club_id, level, title, description, opens_at, due_at, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)`,
                [clubId, level, title, description, opens_at, due_at, auth.user.username]
            );
            await connection.commit();
            return NextResponse.json({ success: true, id: result.insertId }, { status: 201 });
        } catch (e) {
            await connection.rollback();
            throw e;
        } finally {
            connection.release();
        }
    } catch (error: any) {
        console.error('SAMAM task create error:', error);
        return NextResponse.json({ error: safeMessage(error, 'Failed to add the task') }, { status: 500 });
    }
}
