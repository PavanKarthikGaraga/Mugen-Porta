import pool from '@/lib/db';
import { NextResponse } from 'next/server';
import { activityLevelColumn, ensureActivityReportsTable, getTableColumns } from '@/lib/dbMigrate';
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

// GET /api/public/activities/dept-clubs/completed
export async function GET() {
    try {
        await ensureActivityReportsTable();
        const columns = await getTableColumns('activity_reports');
        const levelColumn = await activityLevelColumn('ac');
        const hasPdf = columns.has('report_pdf_url');

        const [rows]: any = await pool.execute(`
            SELECT
                ac.code,
                ac.title,
                ac.description,
                ac.domain,
                ac.category,
                ${levelColumn},
                ac.difficulty,
                ac.sdc_credits,
                ac.activity_date,
                ac.start_time,
                ac.end_time,
                ac.venue,
                ac.poster_url     AS main_poster_url,
                ar.id             AS report_id,
                ar.status         AS report_status,
                ar.generated_at   AS report_generated_at,
                ar.overview,
                ar.objectives,
                ar.proceedings,
                ar.key_highlights,
                ar.learning_outcomes AS report_learning_outcomes,
                ar.conclusion,
                ar.gallery,
                ar.attendance_sheets,
                ar.poster_url     AS report_poster_url,
                ar.permission_letter_url,
                ${hasPdf ? 'ar.report_pdf_url' : 'NULL AS report_pdf_url'},
                c.name            AS club_name
            FROM activity_catalogue ac
            LEFT JOIN activity_reports ar ON ar.activity_code = ac.code
            LEFT JOIN club_activity_mappings cam ON ac.code = cam.activity_code
            LEFT JOIN clubs c ON cam.club_id = c.id
        WHERE ar.status = 'generated'
          AND ac.domain = 'DEPT. CLUBS'
            ORDER BY ac.activity_date DESC, ac.code ASC
        `);

        const activities = (rows as any[]).map(r => {
            const report = r.report_id ? {
                status:               r.report_status,
                generated_at:         r.report_generated_at,
                overview:             r.overview,
                objectives:           r.objectives,
                proceedings:          r.proceedings,
                key_highlights:       r.key_highlights,
                learning_outcomes:    r.report_learning_outcomes,
                conclusion:           r.conclusion,
                gallery:              parseJson(r.gallery),
                attendance_sheets:    parseJson(r.attendance_sheets),
                poster_url:           r.report_poster_url,
                permission_letter_url: r.permission_letter_url,
                report_pdf_url:       r.report_pdf_url,
            } : null;

            return {
                code:           r.code,
                title:          r.title,
                description:    r.description,
                domain:         r.domain,
                category:       r.club_name || r.category,
                // One of the six SAMAM levels; null until one is chosen.
                level:          r.samam_level ?? null,
                // Legacy, only for older activities that have no level yet.
                difficulty:     r.samam_level ? null : r.difficulty ?? null,
                sdc_credits:    r.sdc_credits,
                activity_date:  r.activity_date,
                start_time:     r.start_time,
                end_time:       r.end_time,
                venue:          r.venue,
                poster_url:     r.report_poster_url || r.main_poster_url || null,
                report,
            };
        });

        return NextResponse.json({ success: true, total: activities.length, activities }, { headers: CORS_HEADERS });
    } catch (error: any) {
        console.error('Public DEPT completed activities error:', error);
        return NextResponse.json({ error: 'Failed to fetch completed activities' }, { status: 500, headers: CORS_HEADERS });
    }
}
