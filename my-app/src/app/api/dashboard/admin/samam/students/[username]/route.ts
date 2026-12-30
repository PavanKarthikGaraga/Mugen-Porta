import pool from '@/lib/db';
import { previousPoints, studentLevel } from '@/lib/samamTasks';
import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifyToken } from '@/lib/jwt';
import { safeMessage } from '@/lib/apiSecurity';
import { getCouncilDomains } from '@/lib/councilScope';
import { getFacultyClubIds } from '@/lib/facultyScope';
import { getLeadClubIds } from '@/lib/leadScope';

async function checkAdmin() {
    const cookieStore = await cookies();
    const token = cookieStore.get('tck')?.value;
    if (!token) return null;
    const decoded = await verifyToken(token) as { role: string; username: string } | null;
    if (!decoded || !['admin', 'faculty', 'council', 'lead'].includes(decoded.role)) return null;
    return decoded;
}

export async function GET(_req: Request, { params }: { params: Promise<{ username: string }> }) {
    try {
        const user = await checkAdmin();
        if (!user) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });

        const { username } = await params;

        const scopeConditions: string[] = ['s.username = ?'];
        const scopeParams: any[] = [username];

        if (user.role === 'council') {
            const councilDomains = await getCouncilDomains(user.username);
            if (councilDomains.length === 0) return NextResponse.json({ message: 'Student not found' }, { status: 404 });
            scopeConditions.push(`s.clubId IN (SELECT id FROM clubs WHERE domain IN (${councilDomains.map(() => '?').join(',')}))`);
            scopeParams.push(...councilDomains);
        } else if (user.role === 'faculty') {
            const facultyClubs = await getFacultyClubIds(user.username);
            if (facultyClubs.length === 0) return NextResponse.json({ message: 'Student not found' }, { status: 404 });
            scopeConditions.push(`s.clubId IN (${facultyClubs.map(() => '?').join(',')})`);
            scopeParams.push(...facultyClubs);
        } else if (user.role === 'lead') {
            const leadClubs = await getLeadClubIds(user.username);
            if (leadClubs.length === 0) return NextResponse.json({ message: 'Student not found' }, { status: 404 });
            scopeConditions.push(`s.clubId IN (${leadClubs.map(() => '?').join(',')})`);
            scopeParams.push(...leadClubs);
        }

        const [profileRows] = await pool.execute(`
            SELECT s.username, s.name, s.email, s.branch, s.year, s.gender, s.residenceType,
                   s.selectedDomain, c.name as clubName,
                   sp.career_choice, sp.cgpa, sp.tagline, sp.about
            FROM students s
            LEFT JOIN student_profiles sp ON s.username = sp.username
            LEFT JOIN clubs c ON s.clubId = c.id
            WHERE ${scopeConditions.join(' AND ')}
        `, scopeParams) as any[];

        const profile = (profileRows as any[])[0];
        if (!profile) return NextResponse.json({ message: 'Student not found' }, { status: 404 });

        const [sdcRows, badgeRows, competencyRows] = await Promise.all([
            // SDC / points history
            pool.execute(`
                SELECT t.id, t.credits as points, t.domain, t.category, t.description,
                       t.granted_at, t.granted_by,
                       COALESCE(a.title, t.description) as activity_title
                FROM sdc_transactions t
                LEFT JOIN student_activities a ON t.activity_id = a.id
                WHERE t.username = ?
                ORDER BY t.granted_at DESC
                LIMIT 50
            `, [username]),

            // Badges
            pool.execute(`
                SELECT sb.id, sb.issued_on, sb.earned_from, sb.verification_id,
                       bd.name, bd.icon, bd.domain, bd.rarity, bd.color, bd.bg_color, bd.description
                FROM student_badges sb
                JOIN badge_definitions bd ON sb.badge_id = bd.id
                WHERE sb.username = ?
                ORDER BY sb.issued_on DESC
            `, [username]),

            // Competencies
            pool.execute(`
                SELECT cd.name, cd.category_name, sc.score, sc.level, sc.trend
                FROM student_competencies sc
                JOIN competency_definitions cd ON sc.competency_id = cd.id
                WHERE sc.username = ?
                ORDER BY cd.category_id, cd.sort_order
            `, [username]),
        ]) as any[];

        // Aggregate stats
        const sdcList = sdcRows[0] as any[];
        // From the whole ledger, not the 50 rows listed.
        const [{ points: totalPoints, level }, previous] = await Promise.all([studentLevel(username), previousPoints(username)]);

        const domainBreakdown: Record<string, number> = {};
        sdcList.forEach((r: any) => {
            domainBreakdown[r.domain] = (domainBreakdown[r.domain] || 0) + Number(r.points);
        });

        return NextResponse.json({
            profile: {
                ...profile,
                level,
                totalPoints,
                previousPoints: previous.total,
                badgeCount: (badgeRows[0] as any[]).length,
            },
            sdcHistory: sdcList,
            domainBreakdown,
            badges: badgeRows[0],
            competencies: competencyRows[0],
        });

    } catch (error: any) {
        console.error('SAMAM student detail error:', error);
        return NextResponse.json({ error: safeMessage(error, 'Something went wrong. Please try again later.') }, { status: 500 });
    }
}
