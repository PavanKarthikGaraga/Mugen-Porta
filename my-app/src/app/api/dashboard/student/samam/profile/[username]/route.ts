import pool from '@/lib/db';
import { NextResponse } from 'next/server';
import { studentLevel } from '@/lib/samamTasks';
import { getSessionUser, canAccessUsername, safeMessage } from '@/lib/apiSecurity';

export async function GET(request: Request, { params }: { params: Promise<{ username: string }> }) {
    try {
        const { username } = await params;

        if (!username) {
            return NextResponse.json({ message: "Username is required" }, { status: 400 });
        }

        const sessionUser = await getSessionUser();
        if (!sessionUser) {
            return NextResponse.json({ message: "Authentication required" }, { status: 401 });
        }
        if (!canAccessUsername(sessionUser, username, ['admin', 'faculty', 'lead'])) {
            return NextResponse.json({ message: "Forbidden" }, { status: 403 });
        }

        // Fetch student base data + SAMAM extended profile
        const [studentData] = await pool.execute(
            `SELECT
                s.username, s.name, s.email, s.branch, s.year, s.gender, s.residenceType,
                sp.tagline, sp.about, sp.linkedin_url, sp.github_url, sp.portfolio_url, sp.resume_url,
                sp.career_choice, sp.cgpa, sp.graduation_year,
                sp.avatar_url, sp.banner_url,
                c.name as clubName
             FROM students s
             LEFT JOIN student_profiles sp ON s.username = sp.username
             LEFT JOIN clubs c ON s.clubId = c.id
             WHERE s.username = ?`,
            [username]
        ) as any[];

        if (studentData.length === 0) {
            return NextResponse.json({ message: "Student not found" }, { status: 404 });
        }

        const student = studentData[0];
        const current = await studentLevel(username);

        // Format response, providing fallbacks if sp was null
        return NextResponse.json({
            username: student.username,
            name: student.name,
            email: student.email,
            branch: student.branch,
            year: student.year,
            clubName: student.clubName,
            samam: {
                tagline: student.tagline || 'Student at KL University',
                about: student.about || '',
                links: {
                    linkedin: student.linkedin_url || '',
                    github: student.github_url || '',
                    portfolio: student.portfolio_url || '',
                    resume: student.resume_url || ''
                },
                level: current.level,
                levelProgress: current.levelProgress,
                nextLevel: current.nextLevel ?? current.level,
                careerChoice: student.career_choice || '',
                cgpa: student.cgpa || 0,
                graduationYear: student.graduation_year || '',
                avatarUrl: student.avatar_url || '',
                bannerUrl: student.banner_url || '',
            }
        });

    } catch (error: any) {
        console.error('Database error fetching SAMAM profile:', error);
        return NextResponse.json({ error: safeMessage(error, 'Failed to fetch SAMAM profile') }, { status: 500 });
    }
}
