import { NextResponse } from 'next/server';
import { requireAuth, safeMessage } from '@/lib/apiSecurity';
import { GeminiConfigError } from '@/lib/gemini';
import { analyseNextReports, getMonthlySheet } from '@/lib/monthlySheetAnalysis';

export const dynamic = 'force-dynamic';

const NO_STORE = { headers: { 'Cache-Control': 'no-store' } };

function readMonth(request: Request): string | null {
    const month = new URL(request.url).searchParams.get('month') ?? '';
    return /^20\d{2}-(0[1-9]|1[0-2])$/.test(month) ? month : null;
}
const badMonth = () => NextResponse.json({ error: 'Choose a valid month and year.' }, { status: 400 });

/**
 * GET /api/dashboard/admin/consolidated-monthly?month=YYYY-MM
 *
 * Central activities (iqac_activities) and SAMAM club activities of the five
 * SAC domains (activity_catalogue) of one month that have a generated report.
 * `pending` is the number of reports the AI has not analysed yet.
 */
export async function GET(request: Request) {
    const auth = await requireAuth(['admin']);
    if (auth.response) return auth.response;
    const month = readMonth(request);
    if (!month) return badMonth();

    try {
        return NextResponse.json(await getMonthlySheet(month), NO_STORE);
    } catch (error: any) {
        console.error('Consolidated monthly sheet error:', error);
        return NextResponse.json({ error: safeMessage(error, 'Failed to load the monthly activities.') }, { status: 500 });
    }
}

/** POST ?month=YYYY-MM -> analyses the next few reports, returns { pending }. */
export async function POST(request: Request) {
    const auth = await requireAuth(['admin']);
    if (auth.response) return auth.response;
    const month = readMonth(request);
    if (!month) return badMonth();

    try {
        return NextResponse.json(await analyseNextReports(month, auth.user.username), NO_STORE);
    } catch (error: any) {
        console.error('Consolidated monthly analysis error:', error);
        if (error instanceof GeminiConfigError) {
            return NextResponse.json({ error: 'No Gemini API key is configured on the server.' }, { status: 503 });
        }
        return NextResponse.json({
            error: safeMessage(error, 'The AI service is busy. Reports analysed so far are saved; try again in a minute to continue.'),
        }, { status: 502 });
    }
}
