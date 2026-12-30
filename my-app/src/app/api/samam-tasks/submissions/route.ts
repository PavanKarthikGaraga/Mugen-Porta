import { NextResponse } from 'next/server';
import pool from '@/lib/db';
import { requireAuth, safeMessage } from '@/lib/apiSecurity';
import { canManageClub, ensureTables, manageableClubs } from '@/lib/samamTasks';

export const dynamic = 'force-dynamic';

const STATUSES = new Set(['pending', 'approved', 'rejected']);

// GET /api/samam-tasks/submissions?club=<id>&status=pending — work handed in
// for the caller's clubs, oldest first when pending so nobody waits too long.
export async function GET(request: Request) {
    const auth = await requireAuth(['lead', 'admin']);
    if (auth.response) return auth.response;

    try {
        await ensureTables();
        const { searchParams } = new URL(request.url);
        const club = searchParams.get('club');
        const status = searchParams.get('status') ?? 'pending';
        if (!STATUSES.has(status)) return NextResponse.json({ error: 'Unknown status' }, { status: 400 });

        const scope = await manageableClubs(auth.user);
        if (club && !canManageClub(scope, club)) return NextResponse.json({ error: 'This is not your club' }, { status: 403 });
        const clubs = club ? [club] : scope;
        if (clubs !== null && clubs.length === 0) return NextResponse.json({ submissions: [] });

        const [rows]: any = await pool.execute(
            `SELECT ts.id, ts.username, ts.file_url, ts.file_name, ts.status, ts.reason, ts.points_awarded,
                    DATE_FORMAT(ts.submitted_at, '%Y-%m-%dT%H:%i') AS submitted_at,
                    t.title, t.level, t.club_id, t.deleted_at IS NOT NULL AS removed,
                    s.name, s.branch, s.year
             FROM samam_task_submissions ts
             JOIN samam_tasks t ON t.id = ts.task_id
             JOIN students s ON s.username = ts.username
             WHERE ts.status = ? ${clubs ? `AND t.club_id IN (${clubs.map(() => '?').join(',')})` : ''}
             ORDER BY ts.submitted_at ${status === 'pending' ? 'ASC' : 'DESC'}, ts.id
             LIMIT 500`,
            [status, ...(clubs ?? [])]
        );
        return NextResponse.json({ submissions: rows.map((r: any) => ({ ...r, removed: Boolean(Number(r.removed)) })) });
    } catch (error: any) {
        console.error('SAMAM task submissions error:', error);
        return NextResponse.json({ error: safeMessage(error, 'Failed to load submissions') }, { status: 500 });
    }
}
