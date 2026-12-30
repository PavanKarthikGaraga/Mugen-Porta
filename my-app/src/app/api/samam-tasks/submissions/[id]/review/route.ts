import { NextResponse } from 'next/server';
import pool from '@/lib/db';
import { requireAuth, safeMessage } from '@/lib/apiSecurity';
import { ensureNotificationsTable } from '@/lib/dbMigrate';
import { canManageClub, ensureTables, levelRule, manageableClubs, nowInIndia } from '@/lib/samamTasks';
import { taskPointsCategory } from '@/lib/samamTaskRules.mjs';

// POST /api/samam-tasks/submissions/[id]/review — approve or reject work.
// Approving adds the level's points to the student's SAMAM points, once.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
    const auth = await requireAuth(['lead', 'admin']);
    if (auth.response) return auth.response;

    try {
        const body = await request.json().catch(() => ({}));
        const status = body?.status;
        const reason = typeof body?.reason === 'string' ? body.reason.trim() : '';
        if (status !== 'approved' && status !== 'rejected') return NextResponse.json({ error: 'Choose approve or reject' }, { status: 400 });
        if (status === 'rejected' && !reason) return NextResponse.json({ error: 'Give the student a reason' }, { status: 400 });

        await ensureTables();
        const clubs = await manageableClubs(auth.user);
        const { id } = await params;

        const connection = await pool.getConnection();
        let sub: any;
        let points: number | null = null;
        try {
            await connection.beginTransaction();
            // The row lock makes a double click (or two reviewers) safe: the
            // second one waits, then finds it already reviewed.
            const [rows]: any = await connection.query(
                `SELECT ts.id, ts.username, ts.status, t.id AS task_id, t.title, t.level, t.club_id, c.domain
                 FROM samam_task_submissions ts
                 JOIN samam_tasks t ON t.id = ts.task_id
                 LEFT JOIN clubs c ON c.id = t.club_id
                 WHERE ts.id = ? FOR UPDATE`,
                [id]
            );
            sub = rows[0];
            const refuse = async (error: string, code: number) => { await connection.rollback(); return NextResponse.json({ error }, { status: code }); };
            if (!sub || !canManageClub(clubs, sub.club_id)) return await refuse('Submission not found', 404);
            if (sub.status !== 'pending') return await refuse('This submission has already been reviewed', 409);

            if (status === 'approved') {
                points = levelRule(sub.level).points;
                if (points === null) return await refuse(`${sub.level} tasks have no points set yet, so they can't be approved`, 409);
                const category = taskPointsCategory(sub.task_id);
                const [already]: any = await connection.query(
                    'SELECT 1 FROM sdc_transactions WHERE username = ? AND category = ? LIMIT 1', [sub.username, category]
                );
                if (!already.length) {
                    await connection.query(
                        `INSERT INTO sdc_transactions (username, credits, domain, category, description, granted_by, granted_at)
                         VALUES (?, ?, ?, ?, ?, ?, NOW())`,
                        [sub.username, points, sub.domain ?? null, category, `${sub.level} task: ${sub.title}`, auth.user.username]
                    );
                }
            }
            await connection.query(
                'UPDATE samam_task_submissions SET status = ?, reason = ?, points_awarded = ?, reviewed_by = ?, reviewed_at = ? WHERE id = ?',
                [status, status === 'rejected' ? reason : null, points, auth.user.username, nowInIndia(), id]
            );
            await connection.commit();
        } catch (e) {
            await connection.rollback();
            throw e;
        } finally {
            connection.release();
        }

        try {
            await ensureNotificationsTable();
            await pool.execute('INSERT INTO notifications (username, type, title, message) VALUES (?, ?, ?, ?)', [
                sub.username,
                status === 'approved' ? 'success' : 'alert',
                status === 'approved' ? 'SAMAM Task Approved' : 'SAMAM Task Rejected',
                status === 'approved'
                    ? `Your submission for "${sub.title}" was approved. You earned ${points} SAMAM points.`
                    : `Your submission for "${sub.title}" was rejected. Reason: ${reason}. You can submit again.`,
            ]);
        } catch (e) {
            console.warn('The review was saved but the notification failed:', e);
        }

        return NextResponse.json({ success: true, message: status === 'approved' ? `Approved. ${points} points awarded.` : 'Rejected. The student can submit again.' });
    } catch (error: any) {
        console.error('SAMAM task review error:', error);
        return NextResponse.json({ error: safeMessage(error, 'Failed to save the review') }, { status: 500 });
    }
}
