import { getCouncilDomains } from '@/lib/councilScope';
import { getFacultyClubIds } from '@/lib/facultyScope';
import { getLeadClubIds } from '@/lib/leadScope';
import pool from '@/lib/db';
import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifyToken } from '@/lib/jwt';
import { safeMessage } from '@/lib/apiSecurity';
import { ensureActivitySchema } from '@/lib/dbMigrate';
import { ACTIVITY_LEVEL_ERROR, normalizeActivityLevel } from '@/lib/samamLevels';

async function checkAdmin() {
    const cookieStore = await cookies();
    const token = cookieStore.get('tck')?.value;
    if (!token) return null;
    const decoded = await verifyToken(token) as { role: string; username: string } | null;
    if (!decoded || !['admin', 'faculty', 'council', 'lead'].includes(decoded.role)) return null;
    return decoded;
}

async function isAuthorizedForActivity(user: any, activityCode: string): Promise<boolean> {
    if (user.role === 'council') {
        const councilDomains = await getCouncilDomains(user.username);
        if (councilDomains.length === 0) return false;
        const [rows] = await pool.execute('SELECT domain FROM activity_catalogue WHERE code = ?', [activityCode]);
        if ((rows as any[]).length === 0) return true;
        return councilDomains.includes((rows as any[])[0].domain);
    } else if (user.role === 'faculty') {
        const facultyClubs = await getFacultyClubIds(user.username);
        if (facultyClubs.length === 0) return false;
        const placeholders = facultyClubs.map(() => '?').join(',');
        const [rows] = await pool.execute(`SELECT 1 FROM club_activity_mappings WHERE activity_code = ? AND club_id IN (${placeholders})`, [activityCode, ...facultyClubs]);
        return (rows as any[]).length > 0;
    } else if (user.role === 'lead') {
        const leadClubs = await getLeadClubIds(user.username);
        if (leadClubs.length === 0) return false;
        const placeholders = leadClubs.map(() => '?').join(',');
        const [rows] = await pool.execute(`SELECT 1 FROM club_activity_mappings WHERE activity_code = ? AND club_id IN (${placeholders})`, [activityCode, ...leadClubs]);
        return (rows as any[]).length > 0;
    }
    return true; // admin
}

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
    try {
        const user = await checkAdmin();
        if (!user) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
        const { id } = await params;
        
        if (!await isAuthorizedForActivity(user, id)) {
            return NextResponse.json({ message: 'Unauthorized domain' }, { status: 403 });
        }

        const [rows] = await pool.execute(`
            SELECT * FROM activity_catalogue WHERE code = ?
        `, [id]);

        if ((rows as any[]).length === 0) {
            return NextResponse.json({ message: 'Activity not found' }, { status: 404 });
        }

        const activity = (rows as any[])[0];
        // Parse JSON fields
        ['sdgs', 'outcomes', 'learning_outcomes', 'competencies', 'ga', 'graduate_attributes', 'career', 'resources', 'assignments', 'timeline'].forEach(field => {
            if (activity[field] && typeof activity[field] === 'string') {
                try { activity[field] = JSON.parse(activity[field]); } catch(e) {}
            }
        });

        return NextResponse.json(activity);
    } catch (error: any) {
        console.error('Get activity error:', error);
        return NextResponse.json({ error: safeMessage(error, 'Something went wrong. Please try again later.') }, { status: 500 });
    }
}

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
    try {
        const user = await checkAdmin();
        if (!user) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });

        const { id } = await params;
        
        if (!await isAuthorizedForActivity(user, id)) {
            return NextResponse.json({ message: 'Unauthorized domain' }, { status: 403 });
        }

        const body = await request.json();
        const {
            code, title, description, domain, category, points, max_participants, status,
            activity_pack, faculty_name, sdgs, hours,
            purpose, learning_outcomes, competencies, graduate_attributes, resources, assignments, timeline,
            activity_date, start_time, end_time, venue, registration_open, visibility
        } = body;
        
        if (user.role === 'council') {
            const councilDomains = await getCouncilDomains(user.username);
            if (!councilDomains.includes(domain)) {
                return NextResponse.json({ message: 'Unauthorized domain modification' }, { status: 403 });
            }
        }

        await ensureActivitySchema();
        const [currentRows]: any = await pool.execute('SELECT samam_level FROM activity_catalogue WHERE code = ?', [id]);
        // The level is mandatory: a save must either send a valid one or leave
        // an already-set one alone.
        const samamLevel = normalizeActivityLevel(body.samam_level !== undefined ? body.samam_level : currentRows[0]?.samam_level);
        if (!samamLevel) {
            return NextResponse.json({ field: 'samam_level', message: ACTIVITY_LEVEL_ERROR }, { status: 400 });
        }

        const safeJson = (val: any) => val != null ? JSON.stringify(val) : null;

        const [result] = await pool.execute(`
            UPDATE activity_catalogue
            SET code = ?, title = ?, description = ?, domain = ?, category = ?,
                sdc_credits = ?, max_seats = ?, status = ?,
                samam_level = ?, activity_pack = ?,
                faculty_name = ?, sdgs = ?, hours = ?,
                purpose = ?, learning_outcomes = ?, competencies = ?,
                graduate_attributes = ?, resources = ?, assignments = ?, timeline = ?,
                activity_date = ?, start_time = ?, end_time = ?, venue = ?, registration_open = ?, visibility = ?
            WHERE code = ?
        `, [
            code, title, description, domain, category,
            points, max_participants, status,
            samamLevel, activity_pack,
            faculty_name, safeJson(sdgs), hours,
            purpose, safeJson(learning_outcomes), safeJson(competencies),
            safeJson(graduate_attributes), safeJson(resources), safeJson(assignments), safeJson(timeline),
            (activity_date === '' || activity_date === undefined) ? null : activity_date,
            (start_time === '' || start_time === undefined) ? null : start_time,
            (end_time === '' || end_time === undefined) ? null : end_time,
            venue || null,
            registration_open === undefined ? 1 : Number(registration_open),
            visibility || 'club_members_only',
            id
        ]);

        if ((result as any).affectedRows === 0) {
            return NextResponse.json({ message: 'Activity not found' }, { status: 404 });
        }

        return NextResponse.json({ success: true, message: 'Activity updated' });

    } catch (error: any) {
        console.error('Update activity error:', error);
        return NextResponse.json({ error: safeMessage(error, 'Something went wrong. Please try again later.') }, { status: 500 });
    }
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
    try {
        const user = await checkAdmin();
        if (!user) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });

        const { id } = await params;
        
        if (!await isAuthorizedForActivity(user, id)) {
            return NextResponse.json({ message: 'Unauthorized domain' }, { status: 403 });
        }

        const [result] = await pool.execute('DELETE FROM activity_catalogue WHERE code = ?', [id]);

        if ((result as any).affectedRows === 0) {
            return NextResponse.json({ message: 'Activity not found' }, { status: 404 });
        }

        return NextResponse.json({ success: true, message: 'Activity deleted' });

    } catch (error: any) {
        console.error('Delete activity error:', error);
        return NextResponse.json({ error: safeMessage(error, 'Something went wrong. Please try again later.') }, { status: 500 });
    }
}
