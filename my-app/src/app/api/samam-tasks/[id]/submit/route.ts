import { NextResponse } from 'next/server';
import pool from '@/lib/db';
import { requireAuth, safeMessage } from '@/lib/apiSecurity';
import { ensureTables, isAcceptableFileUrl, levelRule, nowInIndia, studentLevel } from '@/lib/samamTasks';

// POST /api/samam-tasks/[id]/submit — a student hands in work. The file is
// uploaded through /api/upload first; this records its link.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
    const auth = await requireAuth(['student']);
    if (auth.response) return auth.response;

    try {
        const { id } = await params;
        const body = await request.json().catch(() => ({}));
        if (!isAcceptableFileUrl(body?.fileUrl)) return NextResponse.json({ error: 'Upload a file first' }, { status: 400 });
        const fileName = typeof body?.fileName === 'string' ? body.fileName.slice(0, 255) : null;

        await ensureTables();
        const username = auth.user.username;
        const now = nowInIndia();
        const [rows]: any = await pool.execute(
            `SELECT t.id, t.level, (t.opens_at IS NOT NULL AND t.opens_at > ?) AS early, (t.due_at IS NOT NULL AND t.due_at < ?) AS late
             FROM samam_tasks t JOIN students s ON s.clubId = t.club_id
             WHERE t.id = ? AND s.username = ? AND t.deleted_at IS NULL`,
            [now, now, id, username]
        );
        const task = rows[0];
        if (!task) return NextResponse.json({ error: 'Task not found' }, { status: 404 });

        const { level } = await studentLevel(username);
        if (task.level !== level || !levelRule(task.level).open) {
            return NextResponse.json({ error: `This is a ${task.level} task. You can only submit tasks for your current level.` }, { status: 403 });
        }
        if (Number(task.early)) return NextResponse.json({ error: 'This task has not opened yet' }, { status: 409 });
        if (Number(task.late)) return NextResponse.json({ error: 'The deadline for this task has passed' }, { status: 409 });

        // Work in review or already approved can't be replaced; rejected work can.
        const [replaced]: any = await pool.execute(
            `UPDATE samam_task_submissions
             SET file_url = ?, file_name = ?, submitted_at = ?, status = 'pending', reason = NULL, reviewed_by = NULL, reviewed_at = NULL
             WHERE task_id = ? AND username = ? AND status = 'rejected'`,
            [body.fileUrl, fileName, now, task.id, username]
        );
        if (replaced.affectedRows === 0) {
            try {
                await pool.execute(
                    'INSERT INTO samam_task_submissions (task_id, username, file_url, file_name, submitted_at) VALUES (?, ?, ?, ?, ?)',
                    [task.id, username, body.fileUrl, fileName, now]
                );
            } catch (e: any) {
                if (e.code !== 'ER_DUP_ENTRY') throw e;
                return NextResponse.json({ error: 'You have already submitted this task. It can only be replaced if it is rejected.' }, { status: 409 });
            }
        }
        return NextResponse.json({ success: true });
    } catch (error: any) {
        console.error('SAMAM task submit error:', error);
        return NextResponse.json({ error: safeMessage(error, 'Failed to submit the task') }, { status: 500 });
    }
}
