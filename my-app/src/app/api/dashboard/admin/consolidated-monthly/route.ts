import pool from '@/lib/db';
import { NextResponse } from 'next/server';
import { requireAuth, safeMessage } from '@/lib/apiSecurity';
import { ensureActivityReportsTable, ensureIqacTables } from '@/lib/dbMigrate';
import { centralActivityDomain } from '@/lib/centralActivityDomains';
import { CLUB_DOMAINS, NO_CLUB, type ConsolidatedActivity, type ConsolidatedMonthlyData } from '@/lib/consolidatedMonthly';

export const dynamic = 'force-dynamic';

const OUTCOMES_PER_ACTIVITY = 3;

/** Picks 3 random learning outcomes (one per line in the report), kept in report order. */
function pickOutcomes(text: string | null): string[] {
    const points = (text ?? '')
        .split(/\r?\n/)
        .map((line) => line.replace(/\s+/g, ' ').replace(/^\s*(?:[•●▪*–-]|\d+[.)])\s+/, '').trim())
        .filter(Boolean);
    const indexes = points.map((_, i) => i);
    for (let i = indexes.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [indexes[i], indexes[j]] = [indexes[j], indexes[i]];
    }
    return indexes.slice(0, OUTCOMES_PER_ACTIVITY).sort((a, b) => a - b).map((i) => points[i]);
}

const isGenerated = (r: any) => r.report_status === 'generated' || !!r.report_pdf_url;
const toCount = (v: any): number | null => (v === null || v === undefined ? null : Number(v));

/**
 * GET /api/dashboard/admin/consolidated-monthly?month=YYYY-MM
 *
 * Central activities (iqac_activities) and club activities of the five SAC
 * domains (activity_catalogue) held in one month. An activity counts as
 * completed once its report has been generated.
 */
export async function GET(request: Request) {
    const auth = await requireAuth(['admin']);
    if (auth.response) return auth.response;

    const month = new URL(request.url).searchParams.get('month') ?? '';
    if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(month)) {
        return NextResponse.json({ error: 'Choose a valid month and year.' }, { status: 400 });
    }

    try {
        await Promise.all([ensureIqacTables(), ensureActivityReportsTable()]);
        const start = `${month}-01`;
        const domainMarks = CLUB_DOMAINS.map(() => '?').join(',');

        const [[centralRows], [clubRows]]: any = await Promise.all([
            pool.execute(
                `SELECT a.activity_code AS code, a.title,
                        DATE_FORMAT(a.activity_date, '%Y-%m-%d') AS date,
                        r.status AS report_status, r.report_pdf_url,
                        r.students_participated, r.learning_outcomes
                 FROM iqac_activities a
                 LEFT JOIN iqac_activity_reports r ON r.activity_code = a.activity_code
                 WHERE a.activity_date >= ? AND a.activity_date < DATE_ADD(?, INTERVAL 1 MONTH)
                 ORDER BY a.activity_date ASC, a.activity_code ASC`,
                [start, start]
            ),
            // The organizing club is resolved the same way as on the Completed
            // Activities page: the creating lead's own club when the activity is
            // mapped to it (or to no club), otherwise the earliest mapping. Later
            // mappings are child clubs added automatically.
            pool.execute(
                `SELECT ac.code, ac.title, ac.domain,
                        DATE_FORMAT(ac.activity_date, '%Y-%m-%d') AS date,
                        ar.status AS report_status, ar.report_pdf_url,
                        ar.students_participated, ar.learning_outcomes,
                        (SELECT COUNT(*) FROM activity_enrollments ae
                          WHERE ae.activity_code = ac.code
                            AND ae.attendance_marked = TRUE
                            AND ae.attendance_percentage > 0) AS students_present,
                        COALESCE(
                            (SELECT c.name FROM leads l JOIN clubs c ON c.id = l.clubId
                              WHERE l.username = ac.created_by
                                AND (EXISTS (SELECT 1 FROM club_activity_mappings m
                                              WHERE m.activity_code = ac.code AND m.club_id = c.id)
                                     OR NOT EXISTS (SELECT 1 FROM club_activity_mappings m
                                              WHERE m.activity_code = ac.code))
                              LIMIT 1),
                            (SELECT c.name FROM club_activity_mappings m JOIN clubs c ON c.id = m.club_id
                              WHERE m.activity_code = ac.code ORDER BY m.id ASC LIMIT 1)
                        ) AS club
                 FROM activity_catalogue ac
                 LEFT JOIN activity_reports ar ON ar.activity_code = ac.code
                 WHERE ac.activity_date >= ? AND ac.activity_date < DATE_ADD(?, INTERVAL 1 MONTH)
                   AND ac.domain IN (${domainMarks})
                   AND COALESCE(ac.approval_status, 'active') NOT IN ('pending_approval', 'rejected')
                 ORDER BY FIELD(ac.domain, ${domainMarks}), ac.activity_date ASC, ac.code ASC`,
                [start, start, ...CLUB_DOMAINS, ...CLUB_DOMAINS]
            ),
        ]);

        const toActivity = (r: any, domain: string, club: string | null, students: number | null): ConsolidatedActivity => {
            const completed = isGenerated(r);
            return {
                code: r.code,
                title: String(r.title ?? '').replace(/\s+/g, ' ').trim(),
                date: r.date,
                completed,
                domain,
                club,
                students,
                outcomes: completed ? pickOutcomes(r.learning_outcomes) : [],
            };
        };

        const data: ConsolidatedMonthlyData = {
            month,
            central: centralRows.map((r: any) =>
                toActivity(r, centralActivityDomain(r.title ?? ''), null, toCount(r.students_participated))),
            clubs: clubRows.map((r: any) =>
                // The report's figure wins; before a report exists, use locked attendance.
                toActivity(r, r.domain, r.club?.trim() || NO_CLUB, toCount(r.students_participated) ?? (Number(r.students_present) || null))),
        };
        return NextResponse.json(data, { headers: { 'Cache-Control': 'no-store' } });
    } catch (error: any) {
        console.error('Consolidated monthly sheet error:', error);
        return NextResponse.json({ error: safeMessage(error, 'Failed to load the monthly activities.') }, { status: 500 });
    }
}
