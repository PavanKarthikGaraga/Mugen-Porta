import pool from '@/lib/db';
import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifyToken } from '@/lib/jwt';
import { safeMessage } from '@/lib/apiSecurity';
import { ensureActivitySchema } from '@/lib/dbMigrate';
import { getLeadClubIds } from '@/lib/leadScope';
import { getLeadActivitySeries } from '@/lib/leadActivitySeries';
import { ACTIVITY_LEVEL_ERROR, normalizeActivityLevel } from '@/lib/samamLevels';

async function getLeadClubData() {
    const cookieStore = await cookies();
    const token = cookieStore.get('tck')?.value;
    if (!token) return null;
    const decoded = await verifyToken(token);
    if (!decoded || decoded.role !== 'lead') return null;

    // First try with assigned_categories column (may not exist on older DB)
    let leadResult: any[] = [];
    try {
        const [rows]: any = await pool.execute(
            'SELECT l.clubId, c.name as clubName, c.domain as clubDomain, l.assigned_categories FROM leads l LEFT JOIN clubs c ON l.clubId = c.id WHERE l.username = ?',
            [decoded.username as string]
        );
        leadResult = rows;
    } catch (e: any) {
        // If assigned_categories column doesn't exist yet, fall back without it
        if (e.code === 'ER_BAD_FIELD_ERROR' || e.message?.includes('assigned_categories')) {
            const [rows]: any = await pool.execute(
                'SELECT l.clubId, c.name as clubName, c.domain as clubDomain FROM leads l LEFT JOIN clubs c ON l.clubId = c.id WHERE l.username = ?',
                [decoded.username as string]
            );
            leadResult = rows;
        } else {
            throw e;
        }
    }

    if (leadResult.length > 0) {
        let assigned_categories: string[] = [];
        if (leadResult[0].assigned_categories) {
            try {
                assigned_categories = typeof leadResult[0].assigned_categories === 'string'
                    ? JSON.parse(leadResult[0].assigned_categories)
                    : leadResult[0].assigned_categories;
            } catch(e) {}
        }
        // clubId/clubName stay as the parent club (for display); clubIds is
        // the full parent + TEC child clubs scope used for actual queries.
        const clubIds = await getLeadClubIds(decoded.username as string);
        return {
            decoded, clubId: leadResult[0].clubId, clubName: leadResult[0].clubName, clubDomain: leadResult[0].clubDomain,
            clubIds, assigned_categories,
        };
    }
    return null;
}

export async function GET(request: Request) {
    try {
        const leadData = await getLeadClubData();
        if (!leadData) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });

        // The SELECT below reads the schedule/registration columns.
        await ensureActivitySchema();

        const { searchParams } = new URL(request.url);
        const search = searchParams.get('search') || '';
        const { clubIds } = leadData;
        let { assigned_categories } = leadData;

        // Category + code series the Add Activity form auto-fills from the
        // club (see getLeadActivitySeries). Never let it break the list.
        let series: any[] = [];
        try {
            series = await getLeadActivitySeries({
                clubIds, parentClubId: leadData.clubId, assignedCategories: assigned_categories,
            });
        } catch (e) {
            console.error('Lead activity series error:', e);
        }

        const conditions: string[] = [];
        const params: any[] = [];
        let resolved = false;

        // ── Priority 1: club_category_mappings (subcategory-based, covers current + future activities) ──
        // This is the new admin-managed system. If a club has category mappings, use them exclusively.
        if (clubIds.length > 0) {
            try {
                const [catMapRows]: any = await pool.execute(
                    `SELECT category FROM club_category_mappings WHERE club_id IN (${clubIds.map(() => '?').join(',')})`,
                    clubIds
                );
                if (catMapRows.length > 0) {
                    const mappedCategories: string[] = (catMapRows as any[]).map((r: any) => r.category);
                    
                    // Merge these into the response array so the UI editor dropdown restricts to them
                    assigned_categories = [...new Set([...(assigned_categories || []), ...mappedCategories])];

                    conditions.push(`category IN (${mappedCategories.map(() => '?').join(',')})`);
                    params.push(...mappedCategories);
                    resolved = true;
                }
            } catch { /* table may not exist yet — continue to fallbacks */ }
        }

        // ── Priority 2: club_activity_mappings (individual activity mappings — legacy/manual) ──
        if (!resolved && clubIds.length > 0) {
            try {
                const [mapRows]: any = await pool.execute(
                    `SELECT activity_code FROM club_activity_mappings WHERE club_id IN (${clubIds.map(() => '?').join(',')})`,
                    clubIds
                );
                if (mapRows.length > 0) {
                    const codes: string[] = (mapRows as any[]).map((r: any) => r.activity_code);
                    conditions.push(`code IN (${codes.map(() => '?').join(',')})`);
                    params.push(...codes);
                    resolved = true;
                }
            } catch { /* table may not exist yet */ }
        }

        // ── Priority 3: per-lead assigned_categories (legacy direct assignment) ──
        if (!resolved) {
            if (assigned_categories && assigned_categories.length > 0) {
                const categoryPlaceholders = assigned_categories.map(() => '?').join(',');
                conditions.push(`category IN (${categoryPlaceholders})`);
                params.push(...assigned_categories);
                resolved = true;
            } else {
                // Nothing mapped or assigned — return empty so lead knows to contact admin
                return NextResponse.json({ 
                    activities: [], 
                    assigned_categories,
                    series,
                    clubName: leadData.clubName,
                    clubDomain: leadData.clubDomain
                });
            }
        }

        if (search) {

            conditions.push('(title LIKE ? OR code LIKE ?)');
            params.push(`%${search}%`, `%${search}%`);
        }

        const where = `WHERE ${conditions.join(' AND ')}`;

        const [rows] = await pool.execute(`
            SELECT id, code, title, description, domain, category,
                   sdc_credits as points, max_seats as max_participants, status,
                   samam_level, difficulty, activity_pack, faculty_name, sdgs, hours,
                   activity_date, start_time, end_time, venue, registration_open,
                   approval_status, submitted_by, created_at, poster_url,
                   (SELECT COUNT(*) FROM activity_enrollments ar WHERE ar.activity_code = activity_catalogue.code) as enrolledCount,
                   (SELECT 1 FROM activity_enrollments ae WHERE ae.activity_code = activity_catalogue.code AND ae.attendance_marked = TRUE LIMIT 1) as is_attendance_locked
            FROM activity_catalogue
            ${where}
            ORDER BY domain ASC, category ASC, code ASC
        `, params);

        return NextResponse.json({ 
            activities: rows, 
            assigned_categories,
            series,
            clubName: leadData.clubName,
            clubDomain: leadData.clubDomain
        });

    } catch (error: any) {
        console.error('Activities list error:', error);
        return NextResponse.json({ error: safeMessage(error, 'Something went wrong. Please try again later.') }, { status: 500 });
    }
}

export async function POST(request: Request) {
    try {
        const leadData = await getLeadClubData();
        if (!leadData) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });

        const body = await request.json();
        const {
            code, title, description, domain, category, points, max_participants, status,
            activity_pack, faculty_name, sdgs, hours,
            purpose, outcomes, competencies, ga, resources, assignments, timeline,
            activity_date, start_time, end_time, venue, registration_open,
            sdc_credits, max_seats
        } = body;

        const finalPoints = points ?? sdc_credits;
        const finalMaxSeats = max_participants ?? max_seats;

        if (!title || !domain || (finalPoints === undefined) || !code || !category) {
            return NextResponse.json({ message: 'Code, title, domain, category, and points are required' }, { status: 400 });
        }

        const samamLevel = normalizeActivityLevel(body.samam_level);
        if (!samamLevel) {
            return NextResponse.json({ field: 'samam_level', message: ACTIVITY_LEVEL_ERROR }, { status: 400 });
        }

        // A lead may create activities in any series resolved for their
        // club(s) -- mapped/assigned categories, or the club's own name for a
        // club that had none yet. (Checking only leads.assigned_categories
        // rejected the club-name category the form now fills in.)
        const allowedSeries = await getLeadActivitySeries({
            clubIds: leadData.clubIds, parentClubId: leadData.clubId, assignedCategories: leadData.assigned_categories,
        });
        const allowedCategories = new Set<string>([
            ...allowedSeries.map(s => s.category),
            ...(leadData.assigned_categories || []),
        ]);
        if (allowedCategories.size > 0 && !allowedCategories.has(category)) {
            return NextResponse.json({ message: 'You can only create activities in your club\'s categories' }, { status: 403 });
        }

        if ((leadData.clubDomain === 'DEPT. CLUBS' || leadData.clubDomain === 'MHS. CLUBS') && domain !== leadData.clubDomain) {
            return NextResponse.json({ message: `You can only create activities in your department domain (${leadData.clubDomain})` }, { status: 403 });
        }

        await ensureActivitySchema();

        const safeJson = (val: any) => val ? JSON.stringify(val) : null;
        // MySQL rejects '' for DATE/TIME columns in strict mode.
        const blankToNull = (val: any) => (val === '' || val === undefined ? null : val);

        let result: any;
        try {
            [result] = await pool.execute(`
                INSERT INTO activity_catalogue
                (code, title, description, domain, category, sdc_credits, max_seats, status,
                 samam_level, activity_pack, faculty_name, sdgs, hours,
                 purpose, outcomes, competencies, ga, resources, assignments, timeline,
                 activity_date, start_time, end_time, venue, registration_open,
                 created_by, submitted_by, approval_status, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', NOW())
            `, [
                code, title, description || '', domain, category, finalPoints, finalMaxSeats || null, status || 'upcoming',
                samamLevel, activity_pack || null, faculty_name || null,
                safeJson(sdgs), hours || 0.0,
                purpose || null, safeJson(outcomes), safeJson(competencies), safeJson(ga),
                safeJson(resources), safeJson(assignments), safeJson(timeline),
                blankToNull(activity_date), blankToNull(start_time), blankToNull(end_time),
                venue || null, registration_open === undefined ? 1 : Number(registration_open),
                leadData.decoded.username || 'lead', leadData.decoded.username || 'lead'
            ]);
        } catch (sqlError: any) {
            if (sqlError?.code === 'ER_DUP_ENTRY') {
                return NextResponse.json({ field: 'code', message: `Activity code "${code}" is already in use. Click the refresh button next to the code to get the next free one.` }, { status: 409 });
            }
            return NextResponse.json({ error: sqlError.message, sqlError: true }, { status: 500 });
        }
        const insertId = result.insertId;

        // Auto-map the activity and its category for the club
        try {
            // Map to the club whose series this is (a lead can manage child
            // clubs too); default to the parent club.
            let ownerClubId: any = leadData.clubId;
            const owner = allowedSeries.find(s => s.category === category && s.club_name);
            if (owner?.club_name && leadData.clubIds.length > 1) {
                const [ownRows]: any = await pool.execute(
                    `SELECT id FROM clubs WHERE name = ? AND id IN (${leadData.clubIds.map(() => '?').join(',')}) LIMIT 1`,
                    [owner.club_name, ...leadData.clubIds]
                );
                if (ownRows.length) ownerClubId = ownRows[0].id;
            }
            await pool.execute(
                `INSERT IGNORE INTO club_activity_mappings (club_id, activity_code) VALUES (?, ?)`,
                [ownerClubId, code]
            );
            
            // Also ensure the club_category_mappings table exists if it doesn't already
            await pool.execute(`
                CREATE TABLE IF NOT EXISTS club_category_mappings (
                    id         INT AUTO_INCREMENT PRIMARY KEY,
                    club_id    VARCHAR(100) NOT NULL,
                    category   VARCHAR(255) NOT NULL,
                    created_by VARCHAR(100) DEFAULT NULL,
                    created_at TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
                    UNIQUE KEY uq_club_category (club_id, category)
                )
            `);

            await pool.execute(
                `INSERT IGNORE INTO club_category_mappings (club_id, category, created_by) VALUES (?, ?, ?)`,
                [ownerClubId, category, leadData.decoded.username || 'lead']
            );
        } catch (mappingError) {
            console.error("Auto-mapping error:", mappingError);
            // We don't fail the entire request if mapping fails, but log it.
        }

        return NextResponse.json({ success: true, id: insertId, message: 'Activity created successfully' }, { status: 201 });

    } catch (error: any) {
        console.error('Create activity error:', error);
        return NextResponse.json({ error: safeMessage(error, 'Something went wrong. Please try again later.') }, { status: 500 });
    }
}
