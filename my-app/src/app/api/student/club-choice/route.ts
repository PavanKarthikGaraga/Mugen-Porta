import { NextResponse } from 'next/server';
import { requireAuth, safeMessage } from '@/lib/apiSecurity';
import { saveClubChoice, type ClubChoiceAnswer } from '@/lib/clubChoice';

function readAnswer(body: any): ClubChoiceAnswer | null {
    if (body?.choice === 'continue') return { choice: 'continue' };
    if (body?.choice !== 'change' || typeof body.clubId !== 'string' || !body.clubId) return null;
    const pathway = typeof body.pathway === 'string' ? body.pathway.trim().slice(0, 150) : '';
    return { choice: 'change', clubId: body.clubId, pathway: pathway || null };
}

// POST /api/student/club-choice — { choice: 'continue' } or
// { choice: 'change', clubId, pathway }. The student is always the one who is
// signed in; rules and the once-per-semester limit are in lib/clubChoice.ts.
export async function POST(request: Request) {
    const auth = await requireAuth(['student']);
    if (auth.response) return auth.response;
    const user = auth.user as any;
    if (user.isProxy) {
        return NextResponse.json({ error: 'Only the student can answer this, from their own login.' }, { status: 403 });
    }

    try {
        const answer = readAnswer(await request.json().catch(() => null));
        if (!answer) return NextResponse.json({ error: 'Choose a club.' }, { status: 400 });

        const result = await saveClubChoice(user, answer);
        if (result.ok === false) return NextResponse.json({ error: result.message, code: result.code }, { status: result.status });
        return NextResponse.json({ success: true, clubName: result.clubName });
    } catch (error: any) {
        console.error('Club choice save error:', error);
        return NextResponse.json({ error: safeMessage(error, 'Your answer was not saved. Please try again.') }, { status: 500 });
    }
}
