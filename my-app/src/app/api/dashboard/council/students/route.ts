import pool from '@/lib/db';
import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/apiSecurity';

async function resolveCouncilDomains(username: string): Promise<string[]> {
    let row: any = null;

    // Try modern multi-domain column first.
    try {
        const [rows]: any = await pool.execute(
            'SELECT assignedDomains, assignedDomain FROM council WHERE username = ?',
            [username]
        );
        if ((rows as any[]).length) row = (rows as any[])[0];
    } catch (e: any) {
        if (e.code !== 'ER_BAD_FIELD_ERROR') throw e;
        // Column missing — add it, then fall back to the single-domain column.
        try { await pool.query('ALTER TABLE council ADD COLUMN assignedDomains JSON NULL'); } catch {}
        try {
            const [rows]: any = await pool.execute(
                'SELECT assignedDomain FROM council WHERE username = ?', [username]
            );
            if ((rows as any[]).length) row = (rows as any[])[0];
        } catch {}
    }

    if (!row) return [];

    if (row.assignedDomains) {
        try {
            const parsed = typeof row.assignedDomains === 'string'
                ? JSON.parse(row.assignedDomains) : row.assignedDomains;
            if (Array.isArray(parsed)) {
                const valid = parsed.filter((d: any) => typeof d === 'string' && d);
                if (valid.length) return valid;
            }
        } catch {}
    }

    return row.assignedDomain ? [row.assignedDomain] : [];
}

export async function GET(request: Request) {
    const auth = await requireAuth(['council']);
    if (auth.response) return auth.response;
    const username = auth.user.username as string;

    try {
        const domains = await resolveCouncilDomains(username);
        if (!domains.length) {
            return NextResponse.json({ error: 'No domains assigned to your account' }, { status: 404 });
        }

        const { searchParams } = new URL(request.url);
        const exportAll    = searchParams.get('all') === 'true';
        const search       = searchParams.get('search')   || '';
        const year         = searchParams.get('year')     || '';
        const domainFilter = searchParams.get('domain')   || '';
        const clubId       = searchParams.get('clubId')   || '';
        const branch       = searchParams.get('branch')   || '';
        const campus       = searchParams.get('campus')   || '';
        const residenceType = searchParams.get('residenceType') || '';
        const careerChoice = searchParams.get('careerChoice') || '';
        // parseInt can yield NaN on garbage input ("?page=abc") — NaN would
        // poison every derived value below, so fall back to the defaults.
        const parsedPage  = parseInt(searchParams.get('page')  || '1');
        const parsedLimit = parseInt(searchParams.get('limit') || '50');
        const page         = Number.isNaN(parsedPage)  ? 1  : Math.max(1, parsedPage);
        const limit        = exportAll ? 100000 : Math.min(100, Math.max(1, Number.isNaN(parsedLimit) ? 50 : parsedLimit));
        const offset       = exportAll ? 0 : (page - 1) * limit;

        const requestedDomains = domainFilter
            .split(',')
            .map(d => d.trim())
            .filter(Boolean);
        const invalidDomain = requestedDomains.find(d => !domains.includes(d));
        if (invalidDomain) {
            return NextResponse.json({ error: 'Domain not assigned to you' }, { status: 403 });
        }

        const scopedDomains = requestedDomains.length > 0 ? requestedDomains : domains;
        const domainPh      = scopedDomains.map(() => '?').join(',');

        // Validate optional multi-select club filter.
        const requestedClubs = clubId
            .split(',')
            .map(c => c.trim())
            .filter(Boolean);
        if (requestedClubs.length > 0) {
            const clubPh = requestedClubs.map(() => '?').join(',');
            const [clubRows]: any = await pool.execute(
                `SELECT id FROM clubs WHERE id IN (${clubPh}) AND domain IN (${domainPh})`,
                [...requestedClubs, ...scopedDomains]
            );
            if ((clubRows as any[]).length !== new Set(requestedClubs).size) {
                return NextResponse.json({ error: 'Club not in your domain' }, { status: 403 });
            }
        }

        // Build WHERE conditions and params (domain scoping added below).
        const conditions: string[] = [];
        const params: any[]        = [];

        if (requestedClubs.length > 0) {
            conditions.push(`s.clubId IN (${requestedClubs.map(() => '?').join(',')})`);
            params.push(...requestedClubs);
        }
        if (search)  { conditions.push('(s.name LIKE ? OR s.username LIKE ?)');     params.push(`%${search}%`, `%${search}%`); }
        if (year)    { conditions.push('s.year = ?');                                params.push(year); }
        if (branch)  { conditions.push('s.branch = ?');                              params.push(branch); }
        // For campus, we wrap in try/catch if column missing, but let's assume it exists if admin page uses it
        if (campus)  { conditions.push('s.campus = ?');                              params.push(campus); }
        if (residenceType) { conditions.push('s.residenceType = ?');                 params.push(residenceType); }
        if (careerChoice) { conditions.push('s.careerChoice = ?');                   params.push(careerChoice); }

        // Scope by domain.  Try selectedDomain (populated at registration) and
        // fall back to club membership if the column doesn't exist in this DB.
        async function buildWithDomain(useDomainCol: boolean) {
            const domainCond = useDomainCol
                ? `s.selectedDomain IN (${domainPh})`
                : `s.clubId IN (SELECT id FROM clubs WHERE domain IN (${domainPh}))`;

            const fullConditions = [domainCond, ...conditions];
            const fullParams     = [...scopedDomains, ...params];
            const where          = fullConditions.join(' AND ');

            const [[{ total }]]: any = await pool.execute(
                `SELECT COUNT(*) as total FROM students s WHERE ${where}`,
                fullParams
            );

            // LIMIT / OFFSET interpolated as integers — avoids the
            // "Incorrect arguments to mysqld_stmt_execute" error that some
            // MySQL versions throw when LIMIT/OFFSET are bound parameters.
            const [students]: any = await pool.execute(
                `SELECT s.username, s.name, s.email, s.gender, s.year, s.branch,
                        s.phoneNumber, s.residenceType, s.hostelName, s.busRoute,
                        s.selectedDomain, s.clubId, c.name AS clubName, c.domain AS clubDomain,
                        s.campus, s.careerChoice, s.state, s.district
                 FROM students s
                 LEFT JOIN clubs c ON s.clubId = c.id
                 WHERE ${where}
                 ORDER BY s.name ASC
                 LIMIT ${limit} OFFSET ${offset}`,
                fullParams
            );

            return { students, total: Number(total) };
        }

        let result: { students: any[]; total: number };
        try {
            result = await buildWithDomain(true);
        } catch (e: any) {
            if (e.code === 'ER_BAD_FIELD_ERROR') {
                result = await buildWithDomain(false);
            } else {
                throw e;
            }
        }

        // Get branch list
        let branchList: string[] = [];
        try {
            const [branchRows]: any = await pool.execute('SELECT DISTINCT branch FROM students WHERE branch IS NOT NULL AND branch != "" ORDER BY branch ASC');
            branchList = (branchRows as any[]).map(r => r.branch);
        } catch {}

        return NextResponse.json({
            students: result.students,
            total:    result.total,
            pages:    Math.ceil(result.total / limit),
            page,
            domains,
            branchList
        });

    } catch (error: any) {
        console.error('Council students error:', error);
        return NextResponse.json(
            { error: error?.message || 'Failed to fetch students' },
            { status: 500 }
        );
    }
}
