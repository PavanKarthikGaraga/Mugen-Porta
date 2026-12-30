import pool from '@/lib/db';
import { levelFromPointsSql } from '@/lib/samamLevels';
import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifyToken } from '@/lib/jwt';
import { clampInt, safeMessage } from '@/lib/apiSecurity';
import { getCouncilDomains } from '@/lib/councilScope';
import { getFacultyClubIds } from '@/lib/facultyScope';
import { getLeadClubIds } from '@/lib/leadScope';

const SAC_DOMAINS = ['TEC', 'LCH', 'ESO', 'IIE', 'HWB'];

async function checkAdmin() {
    const cookieStore = await cookies();
    const token = cookieStore.get('tck')?.value;
    if (!token) return null;
    const decoded = await verifyToken(token) as { role: string; username: string } | null;
    if (!decoded || !['admin', 'faculty', 'council', 'lead'].includes(decoded.role)) return null;
    return decoded;
}

function expandDomains(raw: string): string[] {
    const tokens = raw.split(',').map((d) => d.trim()).filter(Boolean);
    const out = new Set<string>();
    for (const token of tokens) {
        if (token === 'ALL_SAC') {
            SAC_DOMAINS.forEach((d) => out.add(d));
        } else if (token !== 'all') {
            out.add(token);
        }
    }
    return Array.from(out);
}

export async function GET(request: Request) {
    try {
        const admin = await checkAdmin();
        if (!admin) {
            return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
        }

        const { searchParams } = new URL(request.url);
        const exportAll = searchParams.get('all') === 'true';
        const page = clampInt(searchParams.get('page'), { min: 1, max: 100000, fallback: 1 });
        const limit = exportAll ? 100000 : clampInt(searchParams.get('limit'), { min: 1, max: 100, fallback: 20 });
        const search = (searchParams.get('search') || '').slice(0, 100);
        const level = (searchParams.get('level') || '').slice(0, 50);
        const year = (searchParams.get('year') || '').slice(0, 20);
        const branch = (searchParams.get('branch') || '').slice(0, 200);
        const domainParam = (searchParams.get('domain') || '').slice(0, 300);
        const clubIdParam = (searchParams.get('clubId') || '').slice(0, 1000);
        const offset = exportAll ? 0 : (page - 1) * limit;

        const conditions: string[] = [];
        const params: any[] = [];

        let scopedClubRows: { id: string; name: string; domain: string }[] = [];

        if (admin.role === 'council') {
            const councilDomains = await getCouncilDomains(admin.username as string);
            if (councilDomains.length > 0) {
                const placeholders = councilDomains.map(() => '?').join(',');
                conditions.push(`s.clubId IN (SELECT id FROM clubs WHERE domain IN (${placeholders}))`);
                params.push(...councilDomains);
                if (!exportAll) {
                    const [clubRows]: any = await pool.execute(
                        `SELECT id, name, domain FROM clubs WHERE domain IN (${placeholders}) ORDER BY domain, name`,
                        councilDomains
                    );
                    scopedClubRows = clubRows;
                }
            } else {
                conditions.push('1 = 0');
            }
        } else if (admin.role === 'faculty') {
            const facultyClubs = await getFacultyClubIds(admin.username as string);
            if (facultyClubs.length > 0) {
                const placeholders = facultyClubs.map(() => '?').join(',');
                conditions.push(`s.clubId IN (${placeholders})`);
                params.push(...facultyClubs);
                if (!exportAll) {
                    const [clubRows]: any = await pool.execute(
                        `SELECT id, name, domain FROM clubs WHERE id IN (${placeholders}) ORDER BY domain, name`,
                        facultyClubs
                    );
                    scopedClubRows = clubRows;
                }
            } else {
                conditions.push('1 = 0');
            }
        } else if (admin.role === 'lead') {
            const leadClubs = await getLeadClubIds(admin.username as string);
            if (leadClubs.length > 0) {
                const placeholders = leadClubs.map(() => '?').join(',');
                conditions.push(`s.clubId IN (${placeholders})`);
                params.push(...leadClubs);
                if (!exportAll) {
                    const [clubRows]: any = await pool.execute(
                        `SELECT id, name, domain FROM clubs WHERE id IN (${placeholders}) ORDER BY domain, name`,
                        leadClubs
                    );
                    scopedClubRows = clubRows;
                }
            } else {
                conditions.push('1 = 0');
            }
        } else if (!exportAll) {
            const [clubRows]: any = await pool.execute(
                'SELECT id, name, domain FROM clubs ORDER BY domain, name'
            );
            scopedClubRows = clubRows;
        }

        if (search) {
            conditions.push('(s.name LIKE ? OR s.username LIKE ?)');
            params.push(`%${search}%`, `%${search}%`);
        }
        if (level) { conditions.push(`${levelFromPointsSql('COALESCE(t.total_points, 0)')} = ?`); params.push(level); }
        if (year) { conditions.push('s.year = ?'); params.push(year); }
        if (branch) {
            const branches = branch.split(',').map((b) => b.trim()).filter(Boolean);
            if (branches.length > 0) {
                conditions.push(`s.branch IN (${branches.map(() => '?').join(',')})`);
                params.push(...branches);
            }
        }
        if (domainParam) {
            const domains = expandDomains(domainParam);
            if (domains.length > 0) {
                const ph = domains.map(() => '?').join(',');
                conditions.push(`COALESCE(NULLIF(s.selectedDomain, ''), c.domain) IN (${ph})`);
                params.push(...domains);
            }
        }
        if (clubIdParam) {
            const clubIds = clubIdParam.split(',').map((c) => c.trim()).filter(Boolean);
            if (clubIds.length > 0) {
                conditions.push(`s.clubId IN (${clubIds.map(() => '?').join(',')})`);
                params.push(...clubIds);
            }
        }

        const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

        // sdc_transactions and student_badges were both LEFT JOINed directly
        // to students -- with N transactions and M badges for the same
        // student, that's a fan-out to N*M rows, and SUM(t.credits) then
        // added each transaction's credits once per badge row instead of
        // once total. Pre-aggregating each table in its own subquery before
        // joining keeps every join 1:1 per username, so nothing multiplies.
        const [students] = await pool.execute(`
            SELECT
                s.username, s.name, s.branch, s.year, s.email,
                s.phoneNumber, s.campus, s.residenceType,
                COALESCE(NULLIF(s.selectedDomain, ''), c.domain) as selectedDomain,
                s.clubId,
                c.name as clubName,
                c.domain as clubDomain,
                ${levelFromPointsSql('COALESCE(t.total_points, 0)')} as level,
                COALESCE(t.total_points, 0) as total_points,
                COALESCE(sb.badge_count, 0) as badge_count,
                NULLIF(GREATEST(
                    COALESCE(t.last_transaction, '1000-01-01'),
                    COALESCE(sp.updated_at, '1000-01-01')
                ), '1000-01-01') as last_activity
            FROM students s
            LEFT JOIN clubs c ON s.clubId = c.id
            LEFT JOIN student_profiles sp ON s.username = sp.username
            LEFT JOIN (
                SELECT username, SUM(credits) as total_points, MAX(granted_at) as last_transaction
                FROM sdc_transactions
                GROUP BY username
            ) t ON s.username = t.username
            LEFT JOIN (
                SELECT username, COUNT(*) as badge_count
                FROM student_badges
                GROUP BY username
            ) sb ON s.username = sb.username
            ${where}
            ORDER BY total_points DESC
            LIMIT ${limit} OFFSET ${offset}
        `, params) as any[];

        const [countResult] = await pool.execute(`
            SELECT COUNT(DISTINCT s.username) as total
            FROM students s
            LEFT JOIN clubs c ON s.clubId = c.id
            LEFT JOIN (
                SELECT username, SUM(credits) as total_points
                FROM sdc_transactions
                GROUP BY username
            ) t ON s.username = t.username
            ${where}
        `, params) as any[];

        const availableDomains = Array.from(
            new Set(scopedClubRows.map((c) => c.domain).filter(Boolean))
        );

        return NextResponse.json({
            students,
            total: (countResult as any[])[0]?.total || 0,
            page,
            limit,
            ...(exportAll ? {} : {
                filterOptions: {
                    domains: availableDomains,
                    clubs: scopedClubRows,
                },
            }),
        });

    } catch (error: any) {
        console.error('SAMAM students list error:', error);
        return NextResponse.json({ error: safeMessage(error, 'Failed to fetch students') }, { status: 500 });
    }
}
