import { NextResponse } from 'next/server';
import pool from '@/lib/db';
import { cookies } from 'next/headers';
import { verifyToken } from '@/lib/jwt';
import { requireAuth, safeMessage } from '@/lib/apiSecurity';
import { ensureActivitySchema } from '@/lib/dbMigrate';
import { ACTIVITY_LEVEL_ERROR, normalizeActivityLevel } from '@/lib/samamLevels';

export async function GET(request: Request) {
  try {
    await ensureActivitySchema();
    const { searchParams } = new URL(request.url);
    const domain = searchParams.get('domain');

    const DEMO_ACCOUNTS = new Set(['2400000000']);

    // Resolve the calling student's club so we can filter by mappings
    let studentClubId: number | null = null;
    let studentDeptDomain: string | null = null;
    let studentClubDomainRaw: string | null = null;
    let categoryMappedCats: string[] = [];   // from club_category_mappings (new system)
    let hasMappings = false;                 // from club_activity_mappings (legacy system)
    let isStudent = false;
    let isDemoAccount = false;
    try {
      const cookieStore = await cookies();
      const token = cookieStore.get('tck')?.value;
      if (token) {
        const decoded = await verifyToken(token);
        if (decoded && decoded.role === 'student') {
          isStudent = true;
          if (DEMO_ACCOUNTS.has(decoded.username as string)) {
            isDemoAccount = true;
          } else {
            const [clubRows]: any = await pool.query(
              `SELECT s.clubId, c.domain as clubDomain FROM students s LEFT JOIN clubs c ON s.clubId = c.id WHERE s.username = ?`, [decoded.username]
            );
            const clubId = clubRows[0]?.clubId;
            const clubDomain = clubRows[0]?.clubDomain;
            studentClubDomainRaw = clubDomain;
            if (clubId) {
              studentClubId = clubId;

              // Priority 1: check club_category_mappings (new subcategory system)
              try {
                const [catRows]: any = await pool.query(
                  `SELECT category FROM club_category_mappings WHERE club_id = ?`, [clubId]
                );
                if (catRows.length > 0) {
                  categoryMappedCats = (catRows as any[]).map((r: any) => r.category);
                }
              } catch { /* table may not exist yet */ }

              // Priority 2 (fallback): club_activity_mappings (individual activity mappings)
              if (categoryMappedCats.length === 0) {
                const [mapCount]: any = await pool.query(
                  `SELECT COUNT(*) as cnt FROM club_activity_mappings WHERE club_id = ?`, [clubId]
                );
                hasMappings = (mapCount[0]?.cnt || 0) > 0;

                // Priority 3 (last resort): domain-wide filter for DEPT/MHS if no mappings at all
                if (!hasMappings && (clubDomain === 'DEPT. CLUBS' || clubDomain === 'MHS. CLUBS')) {
                  studentDeptDomain = clubDomain;
                }
              }
            }
          }
        }
      }
    } catch (e) { /* non-student or table missing — show all */ }

    const conditions: string[] = [`(
      ac.approval_status IN ('active', 'completed') 
      OR ac.status = 'completed'
      OR EXISTS (SELECT 1 FROM activity_enrollments ae WHERE ae.activity_code = ac.code AND ae.attendance_marked = TRUE)
    )`];
    const params: any[] = [];

    if (domain && domain !== 'all') {
      conditions.push(`ac.domain = ?`);
      params.push(domain);
    }

    // Apply the club activity filter based on visibility and mappings
    if (!isDemoAccount && isStudent) {
      const isSacClub = studentClubDomainRaw && ['TEC', 'LCH', 'ESO', 'IIE', 'HWB'].includes(studentClubDomainRaw);
      const isDeptClub = studentClubDomainRaw === 'DEPT. CLUBS';
      const isMhsClub = studentClubDomainRaw === 'MHS. CLUBS';
      
      const visibilityConditions: string[] = [];
      const visibilityParams: any[] = [];
      
      // 1. Open for all students
      visibilityConditions.push(`ac.visibility = 'all_students'`);
      
      // 2. Open for all SAC
      if (isSacClub) {
        visibilityConditions.push(`ac.visibility = 'all_sac'`);
      }
      
      // 3. Open for all Dept
      if (isDeptClub) {
        visibilityConditions.push(`ac.visibility = 'all_dept'`);
      }
      
      // 4. Open for all MHS
      if (isMhsClub) {
        visibilityConditions.push(`ac.visibility = 'all_mhs'`);
      }
      
      // 5. Club Members Only (Default) - requires mapping
      let mappingCondition = '';
      if (categoryMappedCats.length > 0) {
        mappingCondition = `ac.category IN (${categoryMappedCats.map(() => '?').join(',')})`;
        visibilityParams.push(...categoryMappedCats);
      } else if (studentDeptDomain) {
        mappingCondition = `ac.domain = ?`;
        visibilityParams.push(studentDeptDomain);
      } else if (studentClubId && hasMappings) {
        mappingCondition = `EXISTS (
          SELECT 1 FROM club_activity_mappings cam
          WHERE cam.club_id = ? AND cam.activity_code = ac.code
        )`;
        visibilityParams.push(studentClubId);
      }
      
      if (mappingCondition) {
        visibilityConditions.push(`((ac.visibility = 'club_members_only' OR ac.visibility IS NULL OR ac.visibility = '') AND (${mappingCondition}))`);
      }
      
      if (visibilityConditions.length > 0) {
        conditions.push(`(${visibilityConditions.join(' OR ')})`);
        params.push(...visibilityParams);
      } else {
        // If they have no mappings and are not in any domains that match 'all_*', they see nothing but 'all_students'
        conditions.push(`ac.visibility = 'all_students'`);
      }
    }


    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const query = `
      SELECT ac.*,
             (SELECT COUNT(*) FROM activity_enrollments ar WHERE ar.activity_code = ac.code) as real_enrolled_count,
             (SELECT 1 FROM activity_enrollments ae WHERE ae.activity_code = ac.code AND ae.attendance_marked = TRUE LIMIT 1) as is_attendance_locked
      FROM activity_catalogue ac
      ${where}
      ORDER BY ac.domain ASC, ac.category ASC, ac.code ASC
    `;

    const [rows]: any = await pool.query(query, params);

    let enrolledCodes = new Set<string>();
    try {
      const cookieStore = await cookies();
      const token = cookieStore.get('tck')?.value;
      if (token) {
        const decoded = await verifyToken(token);
        if (decoded && decoded.role === 'student') {
          const [enrollments]: any = await pool.query(
            `SELECT activity_code FROM activity_enrollments WHERE username = ?`,
            [decoded.username]
          );
          enrollments.forEach((e: any) => enrolledCodes.add(e.activity_code));
        }
      }
    } catch (e) {
      console.error("Token decode error in activities list:", e);
    }

    // Parse JSON columns back to objects for the frontend
    const activities = rows.map((row: any) => ({
      ...row,
      outcomes: row.outcomes || [],
      timeline: row.timeline || [],
      resources: row.resources || [],
      assignments: row.assignments || [],
      competencies: row.competencies || [],
      career: row.career || [],
      sdgs: row.sdgs || [],
      ga: row.ga || [],
      enrolledCount: row.real_enrolled_count || 0,
      isEnrolled: enrolledCodes.has(row.code)
    }));

    return NextResponse.json({ success: true, data: activities });
  } catch (error: any) {
    console.error("GET Activities Error:", error);
    return NextResponse.json({ success: false, error: safeMessage(error, 'Something went wrong. Please try again later.') }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const auth = await requireAuth(['admin', 'faculty', 'council']);
  if (auth.response) return auth.response;

  try {
    const data = await request.json();
    const {
      code, title, description, domain, category, sdc_credits, max_seats,
      outcomes, timeline, resources, assignments, competencies, career,
      sdgs, ga, facultyFeedback, reflection, purpose, visibility,
      activity_date, start_time, end_time, venue, registration_open
    } = data;

    if (!String(code || '').trim() || !String(title || '').trim()) {
      return NextResponse.json({ success: false, error: 'Activity code and title are required' }, { status: 400 });
    }

    const samamLevel = normalizeActivityLevel(data.samam_level);
    if (!samamLevel) {
      return NextResponse.json({ success: false, field: 'samam_level', error: ACTIVITY_LEVEL_ERROR }, { status: 400 });
    }

    if (auth.user.role === 'council') {
      const { getCouncilDomains } = await import('@/lib/councilScope');
      const councilDomains = await getCouncilDomains(auth.user.username as string);
      if (!councilDomains.includes(domain)) {
        return NextResponse.json({ success: false, error: 'Unauthorized domain' }, { status: 403 });
      }
    }

    await ensureActivitySchema();

    // MySQL rejects '' for DATE/TIME columns in strict mode.
    const blankToNull = (val: any) => (val === '' || val === undefined ? null : val);

    const query = `
      INSERT INTO activity_catalogue (
        code, title, description, domain, category, sdc_credits, max_seats, 
        outcomes, timeline, resources, assignments, competencies, career, 
        sdgs, ga, facultyFeedback, reflection, purpose, samam_level, status, visibility,
        activity_date, start_time, end_time, venue, registration_open, created_at
      ) VALUES (
        ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, ?, ?, NOW()
      )
    `;

    const [result]: any = await pool.query(query, [
      code, title, description || "", domain || 'TEC', category || 'General',
      sdc_credits || 0, max_seats || 50,
      JSON.stringify(outcomes || []),
      JSON.stringify(timeline || []),
      JSON.stringify(resources || []),
      JSON.stringify(assignments || []),
      JSON.stringify(competencies || []),
      JSON.stringify(career || []),
      JSON.stringify(sdgs || []),
      JSON.stringify(ga || []),
      facultyFeedback || null,
      reflection || null,
      purpose || null,
      samamLevel,
      visibility || 'club_members_only',
      blankToNull(activity_date), blankToNull(start_time), blankToNull(end_time),
      venue || null,
      registration_open === undefined ? 1 : Number(registration_open)
    ]);

    return NextResponse.json({ success: true, insertId: result.insertId });
  } catch (error: any) {
    if (error?.code === 'ER_DUP_ENTRY') {
      return NextResponse.json({ success: false, field: 'code', error: 'That activity code is already in use. Use the refresh button next to the code to get the next free one.' }, { status: 409 });
    }
    console.error("POST Activity Error:", error);
    return NextResponse.json({ success: false, error: safeMessage(error, 'Something went wrong. Please try again later.') }, { status: 500 });
  }
}
