import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifyToken } from '@/lib/jwt';
import { getConnection } from '@/lib/db';
import { clampInt, safeMessage } from '@/lib/apiSecurity';

export async function GET(request) {
    let connection;

    try {
        connection = await getConnection();

        // Verify JWT token from cookie
        const cookieStore = await cookies();
        const token = cookieStore.get('tck')?.value;

        if (!token) {
            return NextResponse.json(
                { message: 'Authentication required' },
                { status: 401 }
            );
        }

        const decoded = await verifyToken(token);
        if (!decoded) {
            return NextResponse.json(
                { message: 'Invalid or expired token' },
                { status: 401 }
            );
        }

        // Check if user is admin or analytics
        if (!['admin', 'analytics'].includes(decoded.role as string)) {
            return NextResponse.json(
                { message: 'Access denied. Admin or Analytics role required.' },
                { status: 403 }
            );
        }

        const { searchParams } = new URL(request.url);
        const page = clampInt(searchParams.get('page'), { min: 1, max: 100000, fallback: 1 });
        const limit = clampInt(searchParams.get('limit'), { min: 1, max: 500, fallback: 50 });
        const all = searchParams.get('all') === 'true'; // For reports evaluation - return all students
        const search = searchParams.get('search')?.trim() || '';
        const domain = searchParams.get('domain')?.trim() || '';
        const year = searchParams.get('year')?.trim() || '';
        const branch = searchParams.get('branch')?.trim() || '';
        const dateRange = searchParams.get('dateRange')?.trim() || '';
        const residenceType = searchParams.get('residenceType')?.trim() || '';
        const clubId = searchParams.get('clubId')?.trim() || '';
        const username = searchParams.get('username')?.trim() || '';
        const campus = searchParams.get('campus')?.trim() || '';
        const careerChoice = searchParams.get('careerChoice')?.trim() || '';

        const offset = all ? 0 : (page - 1) * limit;
        const actualLimit = all ? 20000 : limit; // High ceiling for "all" (export) case — bypasses the normal 500-row page-size clamp

        // Handle single student fetch by username
        if (username) {
            const studentQuery = `
                SELECT
                    s.id,
                    s.username,
                    s.name,
                    s.email,
                    s.branch,
                    s.year,
                    s.phoneNumber,
                    s.clubId,
                    c.name as clubName,
                    s.selectedDomain
                FROM students s
                LEFT JOIN clubs c ON s.clubId = c.id
                WHERE s.username = ?
            `;

            const [studentResult] = await connection.execute(studentQuery, [username]);

            if (studentResult.length === 0) {
                return NextResponse.json({
                    success: true,
                    data: {
                        student: null
                    }
                });
            }

            return NextResponse.json({
                success: true,
                data: {
                    student: studentResult[0]
                }
            });
        }

        // Build WHERE conditions
        let whereConditions = [];
        let queryParams = [];

        if (search && search.length > 0) {
            whereConditions.push('(s.name LIKE ? OR s.username LIKE ? OR s.email LIKE ?)');
            queryParams.push(`%${search}%`, `%${search}%`, `%${search}%`);
        }

        if (domain && domain.length > 0 && domain !== 'all') {
            const rawDomains = domain.split(',').map(d => d.trim()).filter(Boolean);
            const expanded = new Set<string>();
            for (const d of rawDomains) {
                if (d === 'ALL_SAC') {
                    ['TEC', 'LCH', 'ESO', 'IIE', 'HWB'].forEach(x => expanded.add(x));
                } else if (d !== 'all') {
                    expanded.add(d);
                }
            }
            const domainList = Array.from(expanded);
            if (domainList.length > 0) {
                whereConditions.push(`s.selectedDomain IN (${domainList.map(() => '?').join(',')})`);
                queryParams.push(...domainList);
            }
        }

        if (year && year.length > 0 && year !== 'all') {
            whereConditions.push('s.year = ?');
            queryParams.push(year);
        }

        if (branch && branch.length > 0 && branch !== 'all') {
            // Comma-separated for multi-select (e.g. "CSE,ECE,IT"); a single
            // branch with no comma still works the same way as before.
            const branches = branch.split(',').map(b => b.trim()).filter(Boolean);
            if (branches.length > 0) {
                whereConditions.push(`s.branch IN (${branches.map(() => '?').join(',')})`);
                queryParams.push(...branches);
            }
        }

        if (dateRange && dateRange.length > 0 && dateRange !== 'all') {
            const daysAgo = new Date();
            daysAgo.setDate(daysAgo.getDate() - parseInt(dateRange));
            whereConditions.push('s.created_at >= ?');
            queryParams.push(daysAgo.toISOString().slice(0, 19).replace('T', ' '));
        }

        if (residenceType && residenceType.length > 0) {
            whereConditions.push('s.residenceType = ?');
            queryParams.push(residenceType);
        }

        if (clubId && clubId.length > 0) {
            const clubs = clubId.split(',').map(c => c.trim()).filter(Boolean);
            if (clubs.length > 0) {
                whereConditions.push(`s.clubId IN (${clubs.map(() => '?').join(',')})`);
                queryParams.push(...clubs);
            }
        }

        if (campus && campus.length > 0) {
            whereConditions.push('s.campus = ?');
            queryParams.push(campus);
        }

        if (careerChoice && careerChoice.length > 0) {
            whereConditions.push('s.careerChoice = ?');
            queryParams.push(careerChoice);
        }

        const whereClause = whereConditions.length > 0 ? 'WHERE ' + whereConditions.join(' AND ') : '';

        // Get total count
        const countQuery = `SELECT COUNT(*) as total FROM students s ${whereClause}`;
        const [countResult] = await connection.execute(countQuery, queryParams);
        const total = countResult[0].total;
        const pages = Math.ceil(total / limit);

        // Get students data with proper field mapping
        const studentsQuery = `
            SELECT
                s.id,
                s.username,
                s.name,
                s.email,
                s.gender,
                s.year,
                s.branch,
                s.phoneNumber,
                s.residenceType,
                s.hostelName,
                s.selectedDomain,
                s.clubId,
                c.name as clubName,
                s.state,
                s.district,
                s.campus,
                s.careerChoice,
                -- External submissions
                ses.fr as final_report, ses.fyt_l as final_youtube, ses.flk_l as final_linkedin,
                -- External marks
                sem.internal as internal_marks, sem.frm as final_report_marks, sem.fyt_m as final_youtube_marks,
                sem.flk_m as final_linkedin_marks, sem.total as external_total,
                sem.evaluated_by as evaluated_by
            FROM students s
            LEFT JOIN clubs c ON s.clubId = c.id
            LEFT JOIN student_external_submissions ses ON s.username = ses.username
            LEFT JOIN student_external_marks sem ON s.username = sem.username
            ${whereClause}
            ORDER BY s.created_at DESC
            LIMIT ${actualLimit} OFFSET ${offset}
        `;

        const [studentsResult] = await connection.execute(studentsQuery, queryParams);

        // Get usernames for internal submissions query
        const usernames = studentsResult.map(student => student.username);

        // Fetch internal submissions for all students in this batch
        let internalSubmissions = [];
        if (usernames.length > 0) {
            const placeholders = usernames.map(() => '?').join(',');
            const [internalResults] = await connection.execute(
                `SELECT username, num, report, linkedin, youtube, status, reason
                 FROM internal_submissions
                 WHERE username IN (${placeholders})
                 ORDER BY username, num`,
                usernames
            );
            internalSubmissions = internalResults;
        }

        // Group internal submissions by username
        const submissionsByUsername = {};
        internalSubmissions.forEach(sub => {
            if (!submissionsByUsername[sub.username]) {
                submissionsByUsername[sub.username] = [];
            }
            submissionsByUsername[sub.username].push(sub);
        });

        // Transform the data to match the expected format
        const transformedStudents = studentsResult.map(student => {
            const studentInternalSubs = submissionsByUsername[student.username] || [];

            // Format internal submissions for compatibility
            const submissions = [];
            studentInternalSubs.forEach(sub => {
                // Add report for this day
                submissions.push({
                    submission_type: 'report',
                    day_number: sub.num,
                    submission_url: sub.report,
                    status: sub.status,
                    reason: sub.reason,
                    evaluated: sub.status === 'A' || sub.status === 'R'
                });
                // Add LinkedIn for this day
                submissions.push({
                    submission_type: 'linkedin_link',
                    day_number: sub.num,
                    submission_url: sub.linkedin,
                    status: sub.status,
                    reason: sub.reason,
                    evaluated: sub.status === 'A' || sub.status === 'R'
                });
                // Add YouTube for this day
                submissions.push({
                    submission_type: 'youtube_link',
                    day_number: sub.num,
                    submission_url: sub.youtube,
                    status: sub.status,
                    reason: sub.reason,
                    evaluated: sub.status === 'A' || sub.status === 'R'
                });
            });

            return {
                ...student,
                submissions: submissions,
                // Format external submission
                finalSubmission: student.final_report || student.final_youtube || student.final_linkedin ? {
                    final_report_url: student.final_report,
                    presentation_youtube_url: student.final_youtube,
                    presentation_linkedin_url: student.final_linkedin,
                    frm: student.final_report_marks,
                    fyt_m: student.final_youtube_marks,
                    flk_m: student.final_linkedin_marks,
                    total: student.external_total,
                    evaluated: student.external_total > 0
                } : null
            };
        });

        // Get stats by domain (with filters applied)
        const statsQuery = `
            SELECT
                COUNT(*) as total,
                SUM(CASE WHEN selectedDomain = 'TEC' THEN 1 ELSE 0 END) as tec,
                SUM(CASE WHEN selectedDomain = 'LCH' THEN 1 ELSE 0 END) as lch,
                SUM(CASE WHEN selectedDomain = 'ESO' THEN 1 ELSE 0 END) as eso,
                SUM(CASE WHEN selectedDomain = 'IIE' THEN 1 ELSE 0 END) as iie,
                SUM(CASE WHEN selectedDomain = 'HWB' THEN 1 ELSE 0 END) as hwb,
                SUM(CASE WHEN selectedDomain = 'MHS. CLUBS' THEN 1 ELSE 0 END) as mhs,
                SUM(CASE WHEN selectedDomain = 'DEPT. CLUBS' THEN 1 ELSE 0 END) as dept
            FROM students s
            ${whereClause}
        `;

        const [statsResult] = await connection.execute(statsQuery, queryParams);
        const stats = statsResult[0];

        // Club stats: always all clubs with their domain — do NOT apply the
        // student whereClause here; using student conditions on a LEFT JOIN
        // would mis-classify clubs from other domains as matching the filter.
        const clubStatsQuery = `
            SELECT
                c.name as clubName,
                c.id as clubId,
                c.domain as clubDomain,
                COUNT(s.username) as memberCount
            FROM clubs c
            LEFT JOIN students s ON c.id = s.clubId
            GROUP BY c.id, c.name, c.domain
            ORDER BY memberCount DESC
        `;

        const [clubStatsResult] = await connection.execute(clubStatsQuery);

        // Distinct branch list (unfiltered — always show all branches so the dropdown is stable)
        const [branchListResult] = await connection.execute(
            `SELECT DISTINCT branch FROM students WHERE branch IS NOT NULL AND branch != '' ORDER BY branch`
        ) as any[];

        return NextResponse.json({
            success: true,
            data: {
                students: transformedStudents,
                stats,
                clubStats: clubStatsResult,
                branchList: (branchListResult as any[]).map((r: any) => r.branch),
                pagination: all ? null : {
                    page,
                    limit,
                    total,
                    pages
                }
            }
        });

    } catch (error) {
        console.error('Error fetching admin students:', error);
        return NextResponse.json(
            { success: false, message: safeMessage(error, 'Failed to fetch students') },
            { status: 500 }
        );
    } finally {
        if (connection) {
            connection.release();
        }
    }
}