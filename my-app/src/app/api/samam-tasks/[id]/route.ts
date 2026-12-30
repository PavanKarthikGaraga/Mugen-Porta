import { NextResponse } from 'next/server';
import pool from '@/lib/db';
import { requireAuth, safeMessage } from '@/lib/apiSecurity';
import { canManageClub, ensureTables, levelFullError, manageableClubs, nowInIndia, readTaskInput } from '@/lib/samamTasks';

type Params = { params: Promise<{ id: string }> };

/** Runs `change` on a live task the caller may manage, with the row locked. */
async function changeTask(id: string, user: any, change: (connection: any, task: any) => Promise<NextResponse>) {
    await ensureTables();
    const clubs = await manageableClubs(user);
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        const [rows]: any = await connection.query('SELECT * FROM samam_tasks WHERE id = ? AND deleted_at IS NULL FOR UPDATE', [id]);
        // Same answer for "missing" and "another club's", so ids can't be probed.
        const response = rows.length && canManageClub(clubs, rows[0].club_id)
            ? await change(connection, rows[0])
            : NextResponse.json({ error: 'Task not found' }, { status: 404 });
        if (response.ok) await connection.commit(); else await connection.rollback();
        return response;
    } catch (e) {
        await connection.rollback();
        throw e;
    } finally {
        connection.release();
    }
}

// PUT /api/samam-tasks/[id] — edit a task. The club can't be changed.
export async function PUT(request: Request, { params }: Params) {
    const auth = await requireAuth(['lead', 'admin']);
    if (auth.response) return auth.response;
    try {
        const checked = readTaskInput(await request.json().catch(() => ({})));
        if ('error' in checked) return NextResponse.json(checked, { status: 400 });
        const { level, title, description, opens_at, due_at } = checked.input;

        return await changeTask((await params).id, auth.user, async (connection, task) => {
            if (level !== task.level) {
                const full = await levelFullError(connection, task.club_id, level);
                const [subs]: any = await connection.query('SELECT 1 FROM samam_task_submissions WHERE task_id = ? LIMIT 1', [task.id]);
                if (subs.length) {
                    return NextResponse.json({ field: 'level', error: 'Students have already submitted this task, so its level can\'t change.' }, { status: 409 });
                }
                if (full) return NextResponse.json({ field: 'level', error: full }, { status: 409 });
            }
            await connection.query(
                'UPDATE samam_tasks SET level = ?, title = ?, description = ?, opens_at = ?, due_at = ? WHERE id = ?',
                [level, title, description, opens_at, due_at, task.id]
            );
            return NextResponse.json({ success: true });
        });
    } catch (error: any) {
        console.error('SAMAM task update error:', error);
        return NextResponse.json({ error: safeMessage(error, 'Failed to save the task') }, { status: 500 });
    }
}

// DELETE /api/samam-tasks/[id] — take a task off the page. Submissions and any
// points already earned from it are kept.
export async function DELETE(_request: Request, { params }: Params) {
    const auth = await requireAuth(['lead', 'admin']);
    if (auth.response) return auth.response;
    try {
        return await changeTask((await params).id, auth.user, async (connection, task) => {
            await connection.query('UPDATE samam_tasks SET deleted_at = ?, deleted_by = ? WHERE id = ?', [nowInIndia(), auth.user.username, task.id]);
            return NextResponse.json({ success: true });
        });
    } catch (error: any) {
        console.error('SAMAM task delete error:', error);
        return NextResponse.json({ error: safeMessage(error, 'Failed to remove the task') }, { status: 500 });
    }
}
