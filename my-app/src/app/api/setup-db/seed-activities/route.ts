import { NextResponse } from 'next/server';
import pool from '@/lib/db';
import { ACTIVITIES } from '@/app/Data/activities-mock';
import { requireAuth, safeMessage } from '@/lib/apiSecurity';
import { ensureActivitySchema } from '@/lib/dbMigrate';

export async function POST(request) {
  const auth = await requireAuth(['admin']);
  if (auth.response) return auth.response;

  let connection;
  try {
    await ensureActivitySchema();
    connection = await pool.getConnection();
    await connection.beginTransaction();

    let inserted = 0;

    for (const activity of ACTIVITIES) {
      const {
        code, name, description, domain, pack, maxEnrollment, enrolledCount,
        outcomes, timeline, resources, assignments, competencies, career, sdgs, ga,
        facultyFeedback, reflection, purpose, level
      } = activity;

      // Make sure we have fallbacks for required strings to avoid MySQL strict mode errors
      const safeDescription = description || "No description provided.";
      
      const query = `
        INSERT INTO activity_catalogue (
          code, title, description, domain, category, sdc_credits, max_seats, 
          enrolledCount, outcomes, timeline, resources, assignments, 
          competencies, career, sdgs, ga, facultyFeedback, reflection, purpose, status, created_at
        ) VALUES (
          ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', NOW()
        )
        ON DUPLICATE KEY UPDATE
          title = VALUES(title),
          description = VALUES(description),
          domain = VALUES(domain),
          category = VALUES(category),
          max_seats = VALUES(max_seats),
          enrolledCount = VALUES(enrolledCount),
          outcomes = VALUES(outcomes),
          timeline = VALUES(timeline),
          resources = VALUES(resources),
          assignments = VALUES(assignments),
          competencies = VALUES(competencies),
          career = VALUES(career),
          sdgs = VALUES(sdgs),
          ga = VALUES(ga),
          facultyFeedback = VALUES(facultyFeedback),
          reflection = VALUES(reflection),
          purpose = VALUES(purpose)
      `;

      await connection.query(query, [
        code,
        name,
        safeDescription,
        domain || 'TEC',
        pack || 'General',
        maxEnrollment || 0,
        enrolledCount || 0,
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
        purpose || null
      ]);
      
      inserted++;
    }

    await connection.commit();
    return NextResponse.json({ success: true, message: `Successfully seeded ${inserted} activities.` });
  } catch (error: any) {
    if (connection) await connection.rollback();
    console.error("Database Seeding Error:", error);
    return NextResponse.json({ success: false, error: safeMessage(error, 'Activity seeding failed') }, { status: 500 });
  } finally {
    if (connection) connection.release();
  }
}
