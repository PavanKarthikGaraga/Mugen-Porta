import pool from '@/lib/db';
import { NextResponse } from 'next/server';
import { activityLevelColumn, ensureActivitySchema, getTableColumns } from '@/lib/dbMigrate';
import { formatClubDomain } from '@/lib/clubFormatting';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

function parseJson(val: any): any {
    if (!val) return [];
    if (typeof val !== 'string') return val;
    try { return JSON.parse(val); } catch { return []; }
}

const CORS_HEADERS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0',
    'Pragma': 'no-cache',
    'Expires': '0',
};

export async function OPTIONS() {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
}

// GET /api/public/activities/dept-clubs/upcoming
export async function GET() {
    try {
        await ensureActivitySchema();
        const columns = await getTableColumns('activity_catalogue');
        const levelColumn = await activityLevelColumn('ac');
        const hasDifficulty = columns.size === 0 || columns.has('difficulty');
        const hasSdgs = columns.size === 0 || columns.has('sdgs');

        const [rows]: any = await pool.execute(`
            SELECT
                ac.code,
                ac.title,
                ac.description,
                ac.domain,
                ac.category,
                c.name AS club_name,
                ${levelColumn},
                ${hasDifficulty ? 'ac.difficulty,' : ''}
                ac.sdc_credits,
                ac.max_seats,
                ac.activity_date,
                ac.start_time,
                ac.end_time,
                ac.venue,
                ac.registration_open,
                ac.outcomes,
                ac.competencies,
                ac.ga
                ${hasSdgs ? ', ac.sdgs' : ''}
            FROM activity_catalogue ac
            LEFT JOIN club_activity_mappings cam ON ac.code = cam.activity_code
            LEFT JOIN clubs c ON cam.club_id = c.id
            WHERE ac.registration_open = 1
              AND ac.activity_date IS NOT NULL
              AND ac.start_time IS NOT NULL
              AND ac.venue IS NOT NULL
              AND ac.venue != ''
              AND ac.domain = 'DEPT. CLUBS'
            ORDER BY ac.activity_date ASC, ac.start_time ASC, ac.code ASC
        `);

        const activities = (rows as any[]).map(r => ({
            code:             r.code,
            title:            r.title,
            description:      r.description,
            domain:           r.domain,
            category:         r.club_name || r.category,
            // One of the six SAMAM levels; null until one is chosen.
            level:            r.samam_level ?? null,
            // Legacy, only for older activities that have no level yet.
            difficulty:       r.samam_level ? null : r.difficulty ?? null,
            sdc_credits:      r.sdc_credits,
            max_seats:        r.max_seats,
            activity_date:    r.activity_date,
            start_time:       r.start_time,
            end_time:         r.end_time,
            venue:            r.venue,
            registration_open: r.registration_open === 1 || r.registration_open === true,
            outcomes:         parseJson(r.outcomes),
            competencies:     parseJson(r.competencies),
            ga:               parseJson(r.ga),
            sdgs:             parseJson(r.sdgs),
        }));

        return NextResponse.json({ success: true, total: activities.length, activities }, { headers: CORS_HEADERS });
    } catch (error: any) {
        console.error('Public DEPT upcoming activities error:', error);
        return NextResponse.json({ error: 'Failed to fetch upcoming activities' }, { status: 500, headers: CORS_HEADERS });
    }
}
