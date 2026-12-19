import pool from '@/lib/db';
import { NextResponse } from 'next/server';
import { verifyDevAccess } from '../../auth-helper';
import { ensureActivityReportsTable, ensureClubGroupMappingsTable } from '@/lib/dbMigrate';
import { ensureLeadChildClubsColumn } from '@/lib/leadScope';
import { MHS_DOMAIN, MHS_GROUP_TYPE, MHS_OTHER_DEPARTMENT, resolveMhsDepartment } from '@/lib/mhsDepartments';
import type {
    MhsActivity, MhsActivityStatus, MhsClub, MhsClubCounts, MhsDepartment,
    MhsDepartmentTotals, MhsLead, MhsReport,
} from '@/lib/mhsReportTypes';

// Always read live data: this report is downloaded as a snapshot of "now".
export const dynamic = 'force-dynamic';
export const revalidate = 0;

const YEARS = ['1st', '2nd', '3rd', '4th', '5th', '6th'];

const emptyCounts = (): MhsClubCounts => ({
    listed: 0, completed: 0, upcoming: 0, awaiting: 0, unscheduled: 0,
    pendingApproval: 0, reportsGenerated: 0, participations: 0,
});

const emptyTotals = (): MhsDepartmentTotals => ({
    ...emptyCounts(),
    clubs: 0, activeClubs: 0, listingOnlyClubs: 0, inactiveClubs: 0,
    clubsWithLead: 0, clubsWithoutLead: 0, students: 0, capacity: 0,
    studentsByYear: {},
});

function addClubToTotals(t: MhsDepartmentTotals, c: MhsClub) {
    t.clubs += 1;
    if (c.status === 'active') t.activeClubs += 1;
    else if (c.status === 'listing_only') t.listingOnlyClubs += 1;
    else t.inactiveClubs += 1;
    if (c.leads.length > 0) t.clubsWithLead += 1; else t.clubsWithoutLead += 1;
    t.students += c.students;
    t.capacity += c.memberLimit;
    for (const k of Object.keys(emptyCounts()) as (keyof MhsClubCounts)[]) t[k] += c[k];
    for (const [y, n] of Object.entries(c.studentsByYear)) t.studentsByYear[y] = (t.studentsByYear[y] || 0) + n;
}

function parseIdList(raw: unknown): string[] {
    if (!raw) return [];
    try {
        const v = typeof raw === 'string' ? JSON.parse(raw) : raw;
        return Array.isArray(v) ? v.filter(x => x != null && x !== '').map(String) : [];
    } catch {
        return [];
    }
}

export async function GET(request: Request) {
    const auth = await verifyDevAccess(request);
    if (!auth.success) return auth.response;

    try {
        await Promise.all([ensureClubGroupMappingsTable(), ensureActivityReportsTable(), ensureLeadChildClubsColumn()]);

        const [[todayRow]]: any = await pool.query(`SELECT DATE_FORMAT(CURDATE(), '%Y-%m-%d') AS today`);
        const today: string = todayRow.today;

        // ── Clubs ───────────────────────────────────────────────────────────
        const [clubRows]: any = await pool.query(
            `SELECT id, name, memberLimit, registration_open FROM clubs WHERE domain = ? ORDER BY id`,
            [MHS_DOMAIN]
        );
        const clubIds: string[] = clubRows.map((r: any) => String(r.id));
        const clubIdSet = new Set(clubIds);

        const [mapRows]: any = await pool.query(
            `SELECT group_name, club_id FROM club_group_mappings WHERE group_type = ? ORDER BY id`,
            [MHS_GROUP_TYPE]
        );
        const deptByClub = new Map<string, string>();
        for (const r of mapRows) {
            if (!deptByClub.has(String(r.club_id))) deptByClub.set(String(r.club_id), String(r.group_name).trim());
        }

        const clubs = new Map<string, MhsClub>();
        for (const r of clubRows) {
            const id = String(r.id);
            clubs.set(id, {
                id,
                name: r.name,
                department: resolveMhsDepartment(id, deptByClub),
                memberLimit: Number(r.memberLimit) || 0,
                registrationOpen: r.registration_open === undefined ? true : Boolean(Number(r.registration_open)),
                students: 0,
                studentsByYear: {},
                leads: [],
                status: 'inactive',
                lastCompletedDate: null,
                activities: [],
                ...emptyCounts(),
            });
        }

        if (clubIds.length > 0) {
            // ── Registered students ─────────────────────────────────────────
            const [studentRows]: any = await pool.query(
                `SELECT clubId, year, COUNT(*) AS n FROM students WHERE clubId IN (?) GROUP BY clubId, year`,
                [clubIds]
            );
            for (const r of studentRows) {
                const club = clubs.get(String(r.clubId));
                if (!club) continue;
                const n = Number(r.n);
                club.students += n;
                const y = r.year || 'Unknown';
                club.studentsByYear[y] = (club.studentsByYear[y] || 0) + n;
            }

            // ── Club leads (parent club + child clubs) ──────────────────────
            const [leadRows]: any = await pool.query(
                `SELECT l.username, l.name, l.email, l.phoneNumber, l.year, l.branch, l.clubId, l.childClubIds
                 FROM leads l
                 JOIN users u ON u.username = l.username AND u.role = 'lead'
                 ORDER BY l.name`
            );
            for (const r of leadRows) {
                const base = {
                    username: String(r.username), name: r.name, year: r.year ?? null,
                    branch: r.branch ?? null, email: r.email ?? null, phone: r.phoneNumber ?? null,
                };
                const parent = r.clubId != null ? String(r.clubId) : null;
                if (parent && clubs.has(parent)) clubs.get(parent)!.leads.push({ ...base, primary: true });
                for (const child of parseIdList(r.childClubIds)) {
                    if (child === parent) continue;
                    const club = clubs.get(child);
                    if (club && !club.leads.some(l => l.username === base.username)) {
                        club.leads.push({ ...base, primary: false } as MhsLead);
                    }
                }
            }
            for (const club of clubs.values()) {
                club.leads.sort((a, b) => Number(b.primary) - Number(a.primary) || a.name.localeCompare(b.name));
            }

            // ── Activities ──────────────────────────────────────────────────
            // Candidate activities: anything mapped to an MHS club, plus anything
            // created in the MHS domain. Each is then credited to ONE organizing
            // club with the same rule as Completed Activities: the creating
            // lead's parent club if the activity is mapped to it, otherwise the
            // earliest mapping. Activities organized by a non-MHS club and merely
            // opened to MHS clubs are therefore not counted here.
            const [candRows]: any = await pool.query(
                `SELECT activity_code AS code FROM club_activity_mappings WHERE club_id IN (?)
                 UNION
                 SELECT code FROM activity_catalogue WHERE domain = ?`,
                [clubIds, MHS_DOMAIN]
            );
            const codes: string[] = candRows.map((r: any) => String(r.code));

            if (codes.length > 0) {
                const [allMaps]: any = await pool.query(
                    `SELECT activity_code, club_id FROM club_activity_mappings WHERE activity_code IN (?) ORDER BY id ASC`,
                    [codes]
                );
                const firstMapping = new Map<string, string>();
                const mappedIds = new Map<string, Set<string>>();
                for (const r of allMaps) {
                    const code = String(r.activity_code), cid = String(r.club_id);
                    if (!firstMapping.has(code)) firstMapping.set(code, cid);
                    if (!mappedIds.has(code)) mappedIds.set(code, new Set());
                    mappedIds.get(code)!.add(cid);
                }

                const [actRows]: any = await pool.query(
                    `SELECT ac.code, ac.title, ac.category, ac.approval_status,
                            DATE_FORMAT(ac.activity_date, '%Y-%m-%d') AS activity_date,
                            l.clubId AS creator_club,
                            COALESCE(e.registered, 0) AS registered,
                            COALESCE(e.present, 0)    AS present,
                            COALESCE(e.locked, 0)     AS locked,
                            EXISTS(SELECT 1 FROM activity_reports ar
                                   WHERE ar.activity_code = ac.code AND ar.status = 'generated') AS report_generated
                     FROM activity_catalogue ac
                     LEFT JOIN leads l ON l.username = ac.created_by
                     LEFT JOIN (
                         SELECT activity_code,
                                SUM(CASE WHEN status <> 'dropped' THEN 1 ELSE 0 END)         AS registered,
                                SUM(CASE WHEN attendance_percentage > 0 THEN 1 ELSE 0 END)    AS present,
                                MAX(CASE WHEN attendance_marked = TRUE THEN 1 ELSE 0 END)     AS locked
                         FROM activity_enrollments
                         WHERE activity_code IN (?)
                         GROUP BY activity_code
                     ) e ON e.activity_code = ac.code
                     WHERE ac.code IN (?)
                       AND COALESCE(ac.approval_status, 'active') <> 'rejected'
                     ORDER BY COALESCE(ac.activity_date, '9999-12-31') DESC, ac.code`,
                    [codes, codes]
                );

                for (const r of actRows) {
                    const code = String(r.code);
                    const mapped = mappedIds.get(code);
                    const creator = r.creator_club != null ? String(r.creator_club) : null;
                    const organizer = creator && (!mapped || mapped.has(creator))
                        ? creator
                        : (firstMapping.get(code) ?? creator);
                    if (!organizer || !clubIdSet.has(organizer)) continue;
                    const club = clubs.get(organizer)!;

                    const completed = Number(r.locked) === 1;
                    const pending = !completed && String(r.approval_status || 'active') !== 'active';
                    const date: string | null = r.activity_date || null;
                    let status: MhsActivityStatus;
                    if (completed) status = 'completed';
                    else if (pending) status = 'pending_approval';
                    else if (!date) status = 'unscheduled';
                    else if (date >= today) status = 'upcoming';
                    else status = 'awaiting';

                    const activity: MhsActivity = {
                        code,
                        title: r.title || code,
                        category: r.category || null,
                        date,
                        status,
                        registered: Number(r.registered) || 0,
                        present: Number(r.present) || 0,
                        reportGenerated: Number(r.report_generated) === 1,
                    };
                    club.activities.push(activity);

                    if (status === 'pending_approval') { club.pendingApproval += 1; continue; }
                    club.listed += 1;
                    if (status === 'completed') {
                        club.completed += 1;
                        club.participations += activity.present;
                        if (activity.reportGenerated) club.reportsGenerated += 1;
                        if (date && (!club.lastCompletedDate || date > club.lastCompletedDate)) club.lastCompletedDate = date;
                    } else if (status === 'upcoming') club.upcoming += 1;
                    else if (status === 'awaiting') club.awaiting += 1;
                    else club.unscheduled += 1;
                }
            }
        }

        // ── Status + department roll-up ─────────────────────────────────────
        const deptMap = new Map<string, MhsDepartment>();
        const summaryTotals = emptyTotals();
        const leadUsernames = new Set<string>();

        for (const club of clubs.values()) {
            club.status = club.completed > 0 ? 'active' : club.listed > 0 ? 'listing_only' : 'inactive';
            club.studentsByYear = Object.fromEntries(
                Object.entries(club.studentsByYear).sort(([a], [b]) => {
                    const ia = YEARS.indexOf(a), ib = YEARS.indexOf(b);
                    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
                })
            );
            club.leads.forEach(l => leadUsernames.add(l.username));

            if (!deptMap.has(club.department)) {
                deptMap.set(club.department, { name: club.department, totals: emptyTotals(), clubs: [] });
            }
            const dept = deptMap.get(club.department)!;
            dept.clubs.push(club);
            addClubToTotals(dept.totals, club);
            addClubToTotals(summaryTotals, club);
        }

        const departments = Array.from(deptMap.values())
            .map(d => ({ ...d, clubs: d.clubs.sort((a, b) => a.name.localeCompare(b.name)) }))
            .sort((a, b) => {
                if (a.name === MHS_OTHER_DEPARTMENT) return 1;
                if (b.name === MHS_OTHER_DEPARTMENT) return -1;
                return a.name.localeCompare(b.name);
            });

        const report: MhsReport = {
            generatedAt: new Date().toISOString(),
            today,
            summary: { ...summaryTotals, departments: departments.length, leads: leadUsernames.size },
            departments,
        };

        return NextResponse.json(report, { headers: { 'Cache-Control': 'no-store, max-age=0' } });
    } catch (error) {
        console.error('MHS report error:', error);
        return NextResponse.json({ error: 'Failed to build MHS report' }, { status: 500 });
    }
}
