import { NextResponse } from 'next/server';
import { requireAuth, safeMessage } from '@/lib/apiSecurity';
import { GeminiConfigError } from '@/lib/gemini';
import { analyseNextReports, getConsolidatedSheet } from '@/lib/monthlySheetAnalysis';
import { parsePeriod } from '@/lib/consolidatedMonthly';

export const dynamic = 'force-dynamic';

const NO_STORE = { headers: { 'Cache-Control': 'no-store' } };

const readPeriod = (request: Request) => parsePeriod(new URL(request.url).searchParams.get('period') ?? '');
const badPeriod = () => NextResponse.json({ error: 'Choose a valid month, semester or academic year.' }, { status: 400 });

/**
 * GET /api/dashboard/admin/consolidated-monthly?period=2026-08 | 2026-27-odd | 2026-27-even | 2026-27-year
 *
 * Central activities (iqac_activities) and SAMAM club activities of the five
 * SAC domains (activity_catalogue) of one period that have a generated report.
 * `pending` is the number of reports the AI has not analysed yet.
 */
export async function GET(request: Request) {
    const auth = await requireAuth(['admin']);
    if (auth.response) return auth.response;
    const period = readPeriod(request);
    if (!period) return badPeriod();

    try {
        return NextResponse.json(await getConsolidatedSheet(period), NO_STORE);
    } catch (error: any) {
        console.error('Consolidated monthly sheet error:', error);
        return NextResponse.json({ error: safeMessage(error, 'Failed to load the activities.') }, { status: 500 });
    }
}

/** POST ?period=... -> analyses the next few reports, returns { pending }. */
export async function POST(request: Request) {
    const auth = await requireAuth(['admin']);
    if (auth.response) return auth.response;
    const period = readPeriod(request);
    if (!period) return badPeriod();

    try {
        return NextResponse.json(await analyseNextReports(period, auth.user.username), NO_STORE);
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
