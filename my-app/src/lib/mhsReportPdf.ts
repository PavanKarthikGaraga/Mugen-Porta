import { jsPDF } from 'jspdf';
import autoTable, { type CellInput, type RowInput, type UserOptions } from 'jspdf-autotable';
import type { MhsActivityStatus, MhsClub, MhsClubStatus, MhsReport } from '@/lib/mhsReportTypes';

/**
 * MHS Clubs Status Report: A4 portrait, dark red & white, double border on
 * all four sides of every page, running header/footer with page numbers.
 */

type RGB = [number, number, number];

const RED: RGB = [151, 0, 3];
const RED_DARK: RGB = [110, 0, 2];
const RED_TINT: RGB = [253, 244, 244];
const RED_LINE: RGB = [236, 210, 210];
const TEXT: RGB = [33, 33, 33];
const MUTED: RGB = [110, 110, 110];
const WHITE: RGB = [255, 255, 255];
const GREEN: RGB = [21, 110, 55];
const AMBER: RGB = [168, 98, 0];

const PAGE_W = 210;
const PAGE_H = 297;
const M = 14;                 // content margin (inside the border)
const CONTENT_W = PAGE_W - M * 2;
const TOP = 25;               // content top on pages 2+ (below running header)
const BOTTOM = PAGE_H - 20;   // content bottom (above footer)

const CLUB_STATUS: Record<MhsClubStatus, { label: string; color: RGB }> = {
    active: { label: 'Active', color: GREEN },
    listing_only: { label: 'Listing only', color: AMBER },
    inactive: { label: 'Inactive', color: RED },
};

const ACTIVITY_STATUS: Record<MhsActivityStatus, { label: string; color: RGB }> = {
    completed: { label: 'Completed', color: GREEN },
    upcoming: { label: 'Upcoming', color: TEXT },
    awaiting: { label: 'Date passed, not closed', color: AMBER },
    unscheduled: { label: 'No date set', color: MUTED },
    pending_approval: { label: 'Pending approval', color: MUTED },
};

const NO_LEAD = 'Club lead not assigned yet';

// jsPDF's built-in Helvetica only covers WinAnsi; normalise anything else.
function clean(v: unknown): string {
    return String(v ?? '')
        .replace(/[\u2018\u2019]/g, "'")
        .replace(/[\u201C\u201D]/g, '"')
        .replace(/[\u2013\u2014]/g, '-')
        .replace(/\u2122/g, '(TM)')
        .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, '')
        .trim();
}

const pct = (num: number, den: number) => (den > 0 ? Math.round((num / den) * 100) : 0);
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function fmtDate(ymd: string | null): string {
    if (!ymd) return '-';
    const [y, m, d] = ymd.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-IN', {
        day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC',
    });
}

function fmtStamp(iso: string): string {
    return new Date(iso).toLocaleString('en-IN', {
        day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
        hour12: true, timeZone: 'Asia/Kolkata',
    }) + ' IST';
}

export function mhsReportFileName(report: MhsReport): string {
    const stamp = new Date(report.generatedAt).toLocaleString('sv-SE', { timeZone: 'Asia/Kolkata' })
        .slice(0, 16).replace(' ', '_').replace(':', '');
    return `MHS_Clubs_Report_${stamp}.pdf`;
}

async function loadLogo(): Promise<{ data: string; ratio: number } | null> {
    try {
        const res = await fetch('/sac-logo.png', { cache: 'force-cache' });
        if (!res.ok) return null;
        const blob = await res.blob();
        const data = await new Promise<string>((resolve, reject) => {
            const fr = new FileReader();
            fr.onload = () => resolve(String(fr.result));
            fr.onerror = reject;
            fr.readAsDataURL(blob);
        });
        const ratio = await new Promise<number>((resolve) => {
            const img = new Image();
            img.onload = () => resolve(img.naturalWidth / img.naturalHeight || 3.92);
            img.onerror = () => resolve(3.92);
            img.src = data;
        });
        return { data, ratio };
    } catch {
        return null;
    }
}

function leadLines(club: MhsClub): string {
    return club.leads
        .map(l => `${clean(l.name)} (${l.username})${l.primary ? '' : ' *'}`)
        .join('\n');
}

export async function generateMhsReportPdf(report: MhsReport): Promise<jsPDF> {
    const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
    const s = report.summary;
    const stamp = fmtStamp(report.generatedAt);
    let y = 0;

    const lastY = () => (doc as any).lastAutoTable?.finalY ?? y;

    const table = (opts: UserOptions) => {
        autoTable(doc, {
            theme: 'grid',
            margin: { top: TOP, bottom: PAGE_H - BOTTOM, left: M, right: M },
            styles: {
                font: 'helvetica', fontSize: 7.8, cellPadding: { top: 1.6, bottom: 1.6, left: 1.8, right: 1.8 },
                textColor: TEXT, lineColor: RED_LINE, lineWidth: 0.15, valign: 'middle', overflow: 'linebreak',
            },
            headStyles: { fillColor: RED, textColor: WHITE, fontStyle: 'bold', fontSize: 7.8, lineColor: RED_DARK },
            footStyles: { fillColor: [246, 226, 226], textColor: RED_DARK, fontStyle: 'bold' },
            alternateRowStyles: { fillColor: RED_TINT },
            ...opts,
        });
        y = lastY();
    };

    const ensureSpace = (needed: number) => {
        if (y + needed > BOTTOM) {
            doc.addPage();
            y = TOP;
        }
    };

    const sectionTitle = (num: string, title: string, intro?: string) => {
        ensureSpace(intro ? 34 : 26);
        y += y <= TOP + 1 ? 6 : 11;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(13);
        doc.setTextColor(...RED);
        doc.text(`${num ? `${num}  ` : ''}${title.toUpperCase()}`, M, y);
        doc.setDrawColor(...RED);
        doc.setLineWidth(0.8);
        doc.line(M, y + 2, M + 22, y + 2);
        doc.setDrawColor(...RED_LINE);
        doc.setLineWidth(0.2);
        doc.line(M + 22, y + 2, PAGE_W - M, y + 2);
        y += 7;
        if (intro) {
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(8.5);
            doc.setTextColor(...MUTED);
            const lines = doc.splitTextToSize(intro, CONTENT_W);
            doc.text(lines, M, y + 1);
            y += lines.length * 3.8 + 2;
        }
    };

    const departmentBand = (title: string, meta: string) => {
        ensureSpace(36);
        y += 3;
        doc.setFillColor(...RED);
        doc.rect(M, y, CONTENT_W, 8, 'F');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.5);
        doc.setTextColor(...WHITE);
        doc.text(clean(title).toUpperCase(), M + 3, y + 5.4);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.text(meta, PAGE_W - M - 3, y + 5.4, { align: 'right' });
        y += 8;
    };

    // ── Cover / executive summary ────────────────────────────────────────────
    const logo = await loadLogo();
    if (logo) {
        const w = 84;
        const h = w / logo.ratio;
        doc.addImage(logo.data, 'PNG', (PAGE_W - w) / 2, 15, w, h);
        y = 15 + h + 6;
    } else {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(14);
        doc.setTextColor(...RED);
        doc.text('KL UNIVERSITY  |  STUDENT ACTIVITY CENTER', PAGE_W / 2, 26, { align: 'center' });
        y = 34;
    }

    doc.setFillColor(...RED);
    doc.rect(M, y, CONTENT_W, 24, 'F');
    doc.setFillColor(...RED_DARK);
    doc.rect(M, y + 24, CONTENT_W, 1.4, 'F');
    doc.setTextColor(...WHITE);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(19);
    doc.text('MHS CLUBS STATUS REPORT', PAGE_W / 2, y + 11, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.text('Department-wise and Club-wise Detailed Overview  |  MHS Dept. Clubs', PAGE_W / 2, y + 18, { align: 'center' });
    y += 32;

    // Meta block
    const meta: [string, string][] = [
        ['Generated on', stamp],
        ['Data source', 'Live SAC dashboard data at the time of generation'],
        ['Scope', `MHS Dept. Clubs only  -  ${plural(s.departments, 'department')}, ${plural(s.clubs, 'club')}`],
    ];
    doc.setFontSize(8.5);
    for (const [k, v] of meta) {
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(...RED_DARK);
        doc.text(k, M, y);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(...TEXT);
        doc.text(v, M + 28, y);
        y += 5;
    }
    y += 3;

    // KPI tiles
    const kpis: [string, string][] = [
        ['Departments', String(s.departments)],
        ['MHS Clubs', String(s.clubs)],
        ['Active Clubs', `${s.activeClubs}`],
        ['Registered Students', s.students.toLocaleString('en-IN')],
        ['Activities Listed', String(s.listed)],
        ['Activities Completed', String(s.completed)],
        ['Completion Rate', `${pct(s.completed, s.listed)}%`],
        ['Clubs Without Lead', String(s.clubsWithoutLead)],
    ];
    const gap = 4;
    const tileW = (CONTENT_W - gap * 3) / 4;
    const tileH = 21;
    kpis.forEach(([label, value], i) => {
        const col = i % 4;
        const row = Math.floor(i / 4);
        const x = M + col * (tileW + gap);
        const ty = y + row * (tileH + gap);
        doc.setDrawColor(...RED_LINE);
        doc.setLineWidth(0.3);
        doc.setFillColor(...WHITE);
        doc.rect(x, ty, tileW, tileH, 'FD');
        doc.setFillColor(...RED);
        doc.rect(x, ty, tileW, 1.6, 'F');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(17);
        const warn = label === 'Clubs Without Lead' && s.clubsWithoutLead > 0;
        doc.setTextColor(...(warn ? RED : RED_DARK));
        doc.text(value, x + tileW / 2, ty + 11.5, { align: 'center' });
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7);
        doc.setTextColor(...MUTED);
        doc.text(label.toUpperCase(), x + tileW / 2, ty + 17, { align: 'center' });
    });
    y += tileH * 2 + gap + 8;

    // Key observations
    const obs: string[] = [];
    obs.push(`${s.activeClubs} of ${s.clubs} MHS clubs (${pct(s.activeClubs, s.clubs)}%) have completed at least one activity; ${s.listingOnlyClubs} have activities listed but none completed, and ${s.inactiveClubs} have not listed any activity yet.`);
    obs.push(`${s.completed} of ${s.listed} listed activities have been completed (${pct(s.completed, s.listed)}%), recording ${s.participations.toLocaleString('en-IN')} student participations. ${s.upcoming} more are scheduled ahead.`);
    obs.push(`${s.students.toLocaleString('en-IN')} students are registered across MHS clubs, filling ${pct(s.students, s.capacity)}% of the ${s.capacity.toLocaleString('en-IN')} available seats.`);
    obs.push(s.clubsWithoutLead > 0
        ? `${plural(s.clubsWithoutLead, 'club')} ${s.clubsWithoutLead === 1 ? 'does' : 'do'} not have a club lead assigned yet (see Section 4).`
        : 'Every MHS club has a club lead assigned.');
    const topDept = [...report.departments].sort((a, b) => b.totals.completed - a.totals.completed)[0];
    if (topDept && topDept.totals.completed > 0) {
        obs.push(`${clean(topDept.name)} leads in activity completion with ${plural(topDept.totals.completed, 'completed activity', 'completed activities')}.`);
    }
    const idleDepts = report.departments.filter(d => d.totals.completed === 0).map(d => clean(d.name));
    if (idleDepts.length > 0 && idleDepts.length < report.departments.length) {
        obs.push(`No completed activity yet in: ${idleDepts.join(', ')}.`);
    }
    if (s.awaiting > 0) obs.push(`${plural(s.awaiting, 'activity', 'activities')} ${s.awaiting === 1 ? 'is' : 'are'} past the scheduled date without attendance being locked.`);
    if (s.pendingApproval > 0) obs.push(`${plural(s.pendingApproval, 'activity', 'activities')} ${s.pendingApproval === 1 ? 'is' : 'are'} awaiting admin approval.`);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(...RED);
    doc.text('KEY OBSERVATIONS', M, y);
    y += 5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.6);
    doc.setTextColor(...TEXT);
    for (const o of obs) {
        const lines = doc.splitTextToSize(o, CONTENT_W - 6);
        ensureSpace(lines.length * 3.9 + 2);
        doc.setFillColor(...RED);
        doc.circle(M + 1.3, y - 1.1, 0.75, 'F');
        doc.text(lines, M + 5, y);
        y += lines.length * 3.9 + 1.6;
    }

    // ── 1. Department overview ──────────────────────────────────────────────
    sectionTitle('1', 'Department Overview',
        'Club activity status, enrolment and activity counts rolled up for each MHS department.');

    table({
        startY: y,
        head: [['Department', 'Clubs', 'Active', 'Listing only', 'Inactive', 'Students', 'Seat fill', 'Listed', 'Completed', 'Upcoming', 'No lead']],
        body: report.departments.map(d => [
            clean(d.name), d.totals.clubs, d.totals.activeClubs, d.totals.listingOnlyClubs, d.totals.inactiveClubs,
            d.totals.students, `${pct(d.totals.students, d.totals.capacity)}%`, d.totals.listed, d.totals.completed,
            d.totals.upcoming,
            { content: d.totals.clubsWithoutLead, styles: d.totals.clubsWithoutLead > 0 ? { textColor: RED, fontStyle: 'bold' } : {} },
        ] as CellInput[]),
        foot: [['Total', s.clubs, s.activeClubs, s.listingOnlyClubs, s.inactiveClubs, s.students,
            `${pct(s.students, s.capacity)}%`, s.listed, s.completed, s.upcoming, s.clubsWithoutLead]],
        columnStyles: { 0: { cellWidth: 36, fontStyle: 'bold' } },
        didParseCell: (data) => { if (data.column.index > 0) data.cell.styles.halign = 'center'; },
    });

    // Year-wise distribution
    const yearKeys = Array.from(new Set(report.departments.flatMap(d => Object.keys(d.totals.studentsByYear))))
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    if (yearKeys.length > 0) {
        ensureSpace(30);
        y += 7;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.5);
        doc.setTextColor(...RED_DARK);
        doc.text('Registered students by year of study', M, y);
        y += 2.5;
        table({
            startY: y,
            head: [['Department', ...yearKeys.map(k => `${k} Year`), 'Total']],
            body: report.departments.map(d => [
                clean(d.name), ...yearKeys.map(k => d.totals.studentsByYear[k] || 0), d.totals.students,
            ]),
            foot: [['Total', ...yearKeys.map(k => s.studentsByYear[k] || 0), s.students]],
            columnStyles: { 0: { cellWidth: 46, fontStyle: 'bold' } },
            didParseCell: (data) => { if (data.column.index > 0) data.cell.styles.halign = 'center'; },
        });
    }

    // ── 2. Department-wise club details ─────────────────────────────────────
    sectionTitle('2', 'Department-wise Club Details',
        'Every MHS club with its registered students (against seat limit), activities listed and completed, current status and club lead. "*" marks a lead whose parent club is a different club.');

    for (const dept of report.departments) {
        const t = dept.totals;
        departmentBand(dept.name,
            `${plural(t.clubs, 'club')}  |  ${t.activeClubs} active  |  ${t.students} students  |  ${t.completed}/${t.listed} activities completed`);
        table({
            startY: y,
            margin: { top: TOP, bottom: PAGE_H - BOTTOM, left: M, right: M },
            head: [['#', 'Club', 'Students', 'Listed', 'Completed', 'Upcoming', 'Last completed', 'Status', 'Club Lead']],
            headStyles: { fillColor: RED, textColor: WHITE, fontStyle: 'bold', fontSize: 7.2, lineColor: RED_DARK, halign: 'center' },
            body: dept.clubs.map((c, i) => {
                const st = CLUB_STATUS[c.status];
                return [
                    i + 1,
                    { content: `${clean(c.name)}\n${c.id}${c.registrationOpen ? '' : '  (registration closed)'}` },
                    `${c.students} / ${c.memberLimit}`,
                    c.listed,
                    c.completed,
                    c.upcoming,
                    fmtDate(c.lastCompletedDate),
                    { content: st.label, styles: { textColor: st.color, fontStyle: 'bold' } },
                    c.leads.length > 0
                        ? leadLines(c)
                        : { content: NO_LEAD, styles: { textColor: RED, fontStyle: 'bolditalic' } },
                ] as CellInput[];
            }) as RowInput[],
            columnStyles: {
                0: { cellWidth: 7, halign: 'center' },
                1: { cellWidth: 36 },
                2: { cellWidth: 16, halign: 'center' },
                3: { cellWidth: 12, halign: 'center' },
                4: { cellWidth: 18, halign: 'center' },
                5: { cellWidth: 17, halign: 'center' },
                6: { cellWidth: 19, halign: 'center' },
                7: { cellWidth: 17, halign: 'center' },
            },
        });
        y += 3;
    }

    // ── 3. Club lead directory ──────────────────────────────────────────────
    sectionTitle('3', 'Club Lead Directory',
        'Student club leads for every MHS club, grouped by department. "*" marks a lead whose parent club is a different club. Clubs without a lead are flagged for follow-up.');

    for (const dept of report.departments) {
        const t = dept.totals;
        departmentBand(dept.name, `${t.clubsWithLead} of ${plural(t.clubs, 'club')} with a lead`);
        const rows: RowInput[] = [];
        for (const c of dept.clubs) {
            const clubCell = `${clean(c.name)}\n${c.id}`;
            if (c.leads.length === 0) {
                rows.push([
                    clubCell,
                    { content: NO_LEAD, colSpan: 5, styles: { textColor: RED, fontStyle: 'bolditalic', halign: 'center' } },
                ]);
                continue;
            }
            for (const l of c.leads) {
                rows.push([
                    clubCell,
                    `${clean(l.name)}${l.primary ? '' : ' *'}`,
                    l.username,
                    [l.year ? `${l.year} Yr` : '', clean(l.branch)].filter(Boolean).join(' / ') || '-',
                    clean(l.email) || '-',
                    clean(l.phone) || '-',
                ]);
            }
        }
        table({
            startY: y,
            head: [['Club', 'Lead Name', 'ID Number', 'Year / Branch', 'Email', 'Phone']],
            body: rows,
            rowPageBreak: 'avoid',
            columnStyles: {
                0: { cellWidth: 42 },
                1: { cellWidth: 32, fontStyle: 'bold' },
                2: { cellWidth: 20 },
                3: { cellWidth: 24 },
                4: { cellWidth: 44 },
                5: { cellWidth: 20 },
            },
        });
        y += 3;
    }

    // ── 4. Attention required ───────────────────────────────────────────────
    const allClubs = report.departments.flatMap(d => d.clubs);
    const noLead = allClubs.filter(c => c.leads.length === 0);
    const inactive = allClubs.filter(c => c.status === 'inactive');
    const awaiting = allClubs.flatMap(c => c.activities.filter(a => a.status === 'awaiting').map(a => ({ c, a })));

    sectionTitle('4', 'Attention Required',
        'Items that need follow-up: clubs without a lead, clubs with no activity listed, and activities whose date has passed without attendance being locked.');

    const subTitle = (text: string) => {
        ensureSpace(22);
        y += 3;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.5);
        doc.setTextColor(...RED_DARK);
        doc.text(text, M, y);
        y += 2.5;
    };
    const noneLine = (text: string) => {
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(8.5);
        doc.setTextColor(...GREEN);
        doc.text(text, M, y + 4);
        y += 8;
    };

    subTitle(`4.1  Clubs without a club lead (${noLead.length})`);
    if (noLead.length) {
        table({
            startY: y,
            head: [['Department', 'Club', 'Club ID', 'Students', 'Listed', 'Completed']],
            body: noLead.map(c => [clean(c.department), clean(c.name), c.id, c.students, c.listed, c.completed]),
            columnStyles: { 3: { halign: 'center' }, 4: { halign: 'center' }, 5: { halign: 'center' } },
        });
        y += 3;
    } else noneLine('All MHS clubs have a club lead assigned.');

    subTitle(`4.2  Clubs with no activity listed (${inactive.length})`);
    if (inactive.length) {
        table({
            startY: y,
            head: [['Department', 'Club', 'Club ID', 'Students', 'Club Lead']],
            body: inactive.map(c => [
                clean(c.department), clean(c.name), c.id, c.students,
                c.leads.length ? leadLines(c) : { content: NO_LEAD, styles: { textColor: RED, fontStyle: 'italic' } },
            ] as CellInput[]),
            columnStyles: { 3: { halign: 'center' } },
        });
        y += 3;
    } else noneLine('Every MHS club has listed at least one activity.');

    subTitle(`4.3  Activities past their date, attendance not locked (${awaiting.length})`);
    if (awaiting.length) {
        table({
            startY: y,
            head: [['Club', 'Code', 'Activity', 'Date', 'Registered']],
            body: awaiting
                .sort((p, q) => (p.a.date || '').localeCompare(q.a.date || ''))
                .map(({ c, a }) => [clean(c.name), a.code, clean(a.title), fmtDate(a.date), a.registered]),
            columnStyles: { 1: { cellWidth: 26 }, 3: { cellWidth: 22, halign: 'center' }, 4: { cellWidth: 18, halign: 'center' } },
        });
        y += 3;
    } else noneLine('No overdue activities.');

    // ── 5. Annexure: activity register ──────────────────────────────────────
    doc.addPage();
    y = TOP;
    sectionTitle('5', 'Annexure - Activity Register',
        'All MHS club activities (rejected ones excluded), grouped by department. "Present" counts students with attendance recorded; "Report" shows whether the activity report has been generated.');

    for (const dept of report.departments) {
        const acts = dept.clubs.flatMap(c => c.activities.map(a => ({ c, a })));
        departmentBand(dept.name, plural(acts.length, 'activity', 'activities'));
        if (acts.length === 0) {
            doc.setFont('helvetica', 'italic');
            doc.setFontSize(8.5);
            doc.setTextColor(...MUTED);
            doc.text('No activities listed by clubs in this department yet.', M + 2, y + 5);
            y += 10;
            continue;
        }
        table({
            startY: y,
            head: [['Club', 'Code', 'Activity', 'Date', 'Status', 'Reg.', 'Present', 'Report']],
            body: acts.map(({ c, a }) => {
                const st = ACTIVITY_STATUS[a.status];
                return [
                    clean(c.name), a.code, clean(a.title), fmtDate(a.date),
                    { content: st.label, styles: { textColor: st.color, fontStyle: 'bold' } },
                    a.registered,
                    a.status === 'completed' ? a.present : '-',
                    a.status === 'completed' ? (a.reportGenerated ? 'Yes' : 'No') : '-',
                ] as CellInput[];
            }) as RowInput[],
            styles: {
                font: 'helvetica', fontSize: 7.2, cellPadding: { top: 1.4, bottom: 1.4, left: 1.6, right: 1.6 },
                textColor: TEXT, lineColor: RED_LINE, lineWidth: 0.15, valign: 'middle', overflow: 'linebreak',
            },
            headStyles: { fillColor: RED_DARK, textColor: WHITE, fontStyle: 'bold', fontSize: 7.2 },
            columnStyles: {
                0: { cellWidth: 31 },
                1: { cellWidth: 22 },
                3: { cellWidth: 19, halign: 'center' },
                4: { cellWidth: 23, halign: 'center' },
                5: { cellWidth: 10, halign: 'center' },
                6: { cellWidth: 14, halign: 'center' },
                7: { cellWidth: 13, halign: 'center' },
            },
        });
        y += 3;
    }

    // Definitions
    sectionTitle('', 'Notes & Definitions');
    const notes: [string, string][] = [
        ['Active club', 'Has at least one completed activity.'],
        ['Listing only', 'Has approved activities listed, but none completed yet.'],
        ['Inactive club', 'Has not listed any approved activity yet.'],
        ['Listed', 'Approved activities organised by the club (includes completed ones; pending-approval and rejected are excluded).'],
        ['Completed', 'Activities whose attendance has been locked by the club lead.'],
        ['Upcoming', `Approved activities dated on or after ${fmtDate(report.today)} that are not yet completed.`],
        ['Organising club', "Each activity is counted once, under the creating lead's club (or the first club it was mapped to), so activities shared across clubs are not double-counted."],
        ['Department', 'Taken from the admin Dept. Mapper; unmapped clubs are grouped by their club ID prefix.'],
    ];
    doc.setFontSize(8.2);
    for (const [k, v] of notes) {
        const lines = doc.splitTextToSize(v, CONTENT_W - 32);
        ensureSpace(lines.length * 3.7 + 2);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(...RED_DARK);
        doc.text(k, M, y);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(...TEXT);
        doc.text(lines, M + 32, y);
        y += lines.length * 3.7 + 1.6;
    }

    // ── Border, running header and footer on every page ─────────────────────
    const pages = doc.getNumberOfPages();
    for (let p = 1; p <= pages; p++) {
        doc.setPage(p);

        // Double border, all four sides
        doc.setDrawColor(...RED);
        doc.setLineWidth(1.4);
        doc.rect(6, 6, PAGE_W - 12, PAGE_H - 12);
        doc.setLineWidth(0.3);
        doc.rect(8.2, 8.2, PAGE_W - 16.4, PAGE_H - 16.4);

        if (p > 1) {
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(8.5);
            doc.setTextColor(...RED);
            doc.text('MHS CLUBS STATUS REPORT', M, 15.5);
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(7.5);
            doc.setTextColor(...MUTED);
            doc.text(`KL University  |  Student Activity Center  |  ${stamp}`, PAGE_W - M, 15.5, { align: 'right' });
            doc.setDrawColor(...RED);
            doc.setLineWidth(0.4);
            doc.line(M, 18, PAGE_W - M, 18);
        }

        doc.setDrawColor(...RED_LINE);
        doc.setLineWidth(0.3);
        doc.line(M, PAGE_H - 16.5, PAGE_W - M, PAGE_H - 16.5);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.2);
        doc.setTextColor(...MUTED);
        doc.text('Confidential - for internal SAC use  |  Generated from live dashboard data', M, PAGE_H - 12.5);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(...RED);
        doc.text(`Page ${p} of ${pages}`, PAGE_W - M, PAGE_H - 12.5, { align: 'right' });
    }

    doc.setProperties({
        title: 'MHS Clubs Status Report',
        subject: `MHS clubs department-wise and club-wise overview, generated ${stamp}`,
        author: 'KL University - Student Activity Center',
        creator: 'SAC Admin Dashboard',
    });

    return doc;
}
