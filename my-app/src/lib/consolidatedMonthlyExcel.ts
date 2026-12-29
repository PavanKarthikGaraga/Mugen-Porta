import type { Borders, Cell, Fill, Workbook, Worksheet } from "exceljs";
import {
    analysePeriod, periodOf, periodRange, STATUS_DONE,
    type ConsolidatedActivity, type ConsolidatedMonthlyData, type SheetPeriod,
} from "@/lib/consolidatedMonthly";

const RED = "FF970003";
const RED_TINT = "FFFBEDED";
const WHITE = "FFFFFFFF";
const INK = "FF1F2937";
const LINK = "FF0563C1"; // Excel's own hyperlink blue
const LINE = "FFE3C9C9";

const ANALYTICS_SHEET = "Analytics";
const CENTRAL_SHEET = "Central Activities";
const CLUB_SHEET = "Club Activities";

const HEADER_ROW = 3;
const LINE_HEIGHT = 15;
const MAX_ROW_HEIGHT = 409; // Excel's limit

const solid = (argb: string): Fill => ({ type: "pattern", pattern: "solid", fgColor: { argb } });
const edge = { style: "thin" as const, color: { argb: LINE } };
const BOX: Partial<Borders> = { top: edge, bottom: edge, left: edge, right: edge };

/** Lines the text wraps to in a column `width` characters wide. */
const wrappedLines = (text: string, width: number) =>
    text.split("\n").reduce((n, line) => n + Math.max(1, Math.ceil(line.length / Math.max(1, width - 2))), 0);

const rowHeight = (lines: number) => Math.min(MAX_ROW_HEIGHT, Math.max(22, lines * LINE_HEIGHT + 7));

function headerCell(cell: Cell) {
    cell.font = { bold: true, color: { argb: WHITE } };
    cell.fill = solid(RED);
    cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    cell.border = BOX;
}

function titleRows(sheet: Worksheet, title: string, subtitle: string, columns: number) {
    sheet.mergeCells(1, 1, 1, columns);
    sheet.mergeCells(2, 1, 2, columns);
    const t = sheet.getCell(1, 1);
    t.value = title;
    t.font = { bold: true, size: 16, color: { argb: WHITE } };
    t.fill = solid(RED);
    t.alignment = { horizontal: "center", vertical: "middle" };
    const s = sheet.getCell(2, 1);
    s.value = subtitle;
    s.font = { bold: true, size: 11, color: { argb: RED } };
    s.fill = solid(RED_TINT);
    s.alignment = { horizontal: "center", vertical: "middle" };
    sheet.getRow(1).height = 30;
    sheet.getRow(2).height = 20;
}

interface ActivityColumn {
    header: string;
    width: number;
    value: (a: ConsolidatedActivity, index: number) => string | number | Date;
    wrap?: boolean;
    numFmt?: string;
    /** Address the cell opens; null leaves it as plain text. */
    link?: (a: ConsolidatedActivity) => string | null;
}

const COL = {
    sno: { header: "S.No", width: 7, value: (_a, i) => i + 1 },
    title: { header: "Activity Name", width: 42, value: (a) => a.title, wrap: true },
    date: { header: "Date", width: 14, value: (a) => new Date(`${a.date}T00:00:00Z`), numFmt: "dd-mmm-yyyy" },
    status: { header: "Status", width: 16, value: () => STATUS_DONE },
    domain: { header: "Domain", width: 13, value: (a) => a.domain },
    club: { header: "Club Name", width: 26, value: (a) => a.club ?? "", wrap: true },
    students: { header: "No. of Students Participated", width: 16, value: (a) => a.students ?? "-", numFmt: "#,##0" },
    outcomes: { header: "Outcomes", width: 85, value: (a) => a.gist, wrap: true },
    report: { header: "Report Link", width: 16, value: (a) => (a.reportUrl ? "View Report" : "Not available"), link: (a) => a.reportUrl },
} satisfies Record<string, ActivityColumn>;

const CENTRAL_COLUMNS: ActivityColumn[] = [COL.sno, COL.title, COL.date, COL.status, COL.domain, COL.students, COL.outcomes, COL.report];
const CLUB_COLUMNS: ActivityColumn[] = [COL.sno, COL.title, COL.date, COL.status, COL.domain, COL.club, COL.students, COL.outcomes, COL.report];

function addActivitySheet(
    workbook: Workbook, name: string, subtitle: string, columns: ActivityColumn[], rows: ConsolidatedActivity[], siteUrl: string,
) {
    const sheet = workbook.addWorksheet(name, {
        views: [{ state: "frozen", xSplit: 2, ySplit: HEADER_ROW, showGridLines: false }],
        pageSetup: { orientation: "landscape", paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: `${HEADER_ROW}:${HEADER_ROW}` },
        properties: { tabColor: { argb: RED } },
    });
    columns.forEach((c, i) => { sheet.getColumn(i + 1).width = c.width; });
    titleRows(sheet, name, subtitle, columns.length);

    const header = sheet.getRow(HEADER_ROW);
    columns.forEach((c, i) => {
        const cell = header.getCell(i + 1);
        cell.value = c.header;
        headerCell(cell);
    });
    header.height = 34;

    if (rows.length === 0) {
        sheet.mergeCells(HEADER_ROW + 1, 1, HEADER_ROW + 1, columns.length);
        const cell = sheet.getCell(HEADER_ROW + 1, 1);
        cell.value = `No ${name.toLowerCase()} in ${subtitle}`;
        cell.alignment = { horizontal: "center", vertical: "middle" };
        cell.border = BOX;
        sheet.getRow(HEADER_ROW + 1).height = 26;
        return;
    }

    rows.forEach((a, index) => {
        const row = sheet.getRow(HEADER_ROW + 1 + index);
        let lines = 1;
        columns.forEach((c, i) => {
            const cell = row.getCell(i + 1);
            const value = c.value(a, index);
            const link = c.link?.(a);
            // Uploads are stored as paths on this site; a workbook needs the full address.
            cell.value = link ? { text: String(value), hyperlink: new URL(link, siteUrl).href, tooltip: "Open the report PDF" } : value;
            cell.border = BOX;
            cell.font = link ? { color: { argb: LINK }, underline: true } : { color: { argb: INK } };
            cell.alignment = c.wrap
                ? { vertical: "middle", wrapText: true }
                : { horizontal: "center", vertical: "middle" };
            if (c.numFmt) cell.numFmt = c.numFmt;
            if (index % 2 === 1) cell.fill = solid(RED_TINT);
            if (c.wrap) lines = Math.max(lines, wrappedLines(String(value), c.width));
        });
        row.height = rowHeight(lines);
    });
    sheet.autoFilter = {
        from: { row: HEADER_ROW, column: 1 },
        to: { row: HEADER_ROW + rows.length, column: columns.length },
    };
}

/** Absolute reference to one data column of an activity sheet. */
function columnRef(sheetName: string, columns: ActivityColumn[], column: ActivityColumn, rowCount: number): string {
    const letter = String.fromCharCode(65 + columns.indexOf(column));
    return `'${sheetName}'!$${letter}$${HEADER_ROW + 1}:$${letter}$${HEADER_ROW + Math.max(1, rowCount)}`;
}

const REPORT_NAMES = { month: "Monthly", odd: "Semester", even: "Semester", year: "Academic Year" } as const;

/**
 * Analytics sheet. Counts are formulas over the two activity sheets, so
 * correcting a domain or a student count there updates the numbers here.
 */
function addAnalyticsSheet(workbook: Workbook, data: ConsolidatedMonthlyData, period: SheetPeriod, subtitle: string) {
    const analysis = analysePeriod(data);
    const COLUMNS = 5;
    const sheet = workbook.addWorksheet(ANALYTICS_SHEET, {
        views: [{ state: "frozen", ySplit: 2, showGridLines: false }],
        pageSetup: { orientation: "landscape", paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
        properties: { tabColor: { argb: RED } },
    });
    const widths = [44, 26, 26, 26, 28];
    widths.forEach((w, i) => { sheet.getColumn(i + 1).width = w; });
    const totalWidth = widths.reduce((a, b) => a + b, 0);
    titleRows(sheet, `Consolidated ${REPORT_NAMES[period.kind]} Activity Report`, subtitle, COLUMNS);

    const ref = (kind: "central" | "club", column: ActivityColumn) => kind === "central"
        ? columnRef(CENTRAL_SHEET, CENTRAL_COLUMNS, column, data.central.length)
        : columnRef(CLUB_SHEET, CLUB_COLUMNS, column, data.clubs.length);

    let r = 4;
    const sectionTitle = (text: string) => {
        sheet.mergeCells(r, 1, r, COLUMNS);
        const cell = sheet.getCell(r, 1);
        cell.value = text;
        cell.font = { bold: true, size: 13, color: { argb: RED } };
        cell.alignment = { vertical: "middle" };
        cell.border = { bottom: { style: "medium", color: { argb: RED } } };
        sheet.getRow(r).height = 24;
        r++;
    };
    const tableHeader = (labels: string[], merge?: [number, number]) => {
        labels.forEach((l, i) => {
            const cell = sheet.getCell(r, i + 1);
            cell.value = l;
            headerCell(cell);
        });
        if (merge) sheet.mergeCells(r, merge[0], r, merge[1]);
        sheet.getRow(r).height = 32;
        r++;
    };
    type Value = string | { formula: string; result: number };
    const tableRow = (values: Value[], opts: { merge?: [number, number]; total?: boolean } = {}) => {
        values.forEach((v, i) => {
            const cell = sheet.getCell(r, i + 1);
            cell.value = v;
            cell.border = BOX;
            cell.font = { bold: !!opts.total || i === 0, color: { argb: opts.total ? RED : INK } };
            cell.alignment = i === 0 ? { vertical: "middle", wrapText: true } : { horizontal: "center", vertical: "middle" };
            cell.numFmt = "#,##0";
            if (opts.total) cell.fill = solid(RED_TINT);
        });
        if (opts.merge) sheet.mergeCells(r, opts.merge[0], r, opts.merge[1]);
        const first = values[0];
        const firstWidth = opts.merge?.[0] === 1 ? widths[0] + widths[1] + widths[2] : widths[0];
        sheet.getRow(r).height = rowHeight(typeof first === "string" ? wrappedLines(first, firstWidth) : 1);
        r++;
    };
    const sum = (col: string, from: number, to: number, result: number): Value =>
        ({ formula: `SUM(${col}${from}:${col}${to})`, result });
    const totalRow = (label: string, from: number, s: typeof analysis.overall, split?: [Value, Value], merge?: [number, number]) => {
        const to = r - 1;
        tableRow([
            label, split?.[0] ?? "", split?.[1] ?? "",
            sum("D", from, to, s.total), sum("E", from, to, s.students),
        ], { total: true, merge });
    };

    // --- Central vs club ---
    sectionTitle("Overall summary");
    tableHeader(["Activity Type", "", "", "Activities Completed", "Students Participated"], [1, 3]);
    let from = r;
    for (const [kind, s] of [["central", analysis.central], ["club", analysis.clubs]] as const) {
        tableRow([
            s.name, "", "",
            { formula: `COUNTIF(${ref(kind, COL.status)},"${STATUS_DONE}")`, result: s.total },
            { formula: `SUM(${ref(kind, COL.students)})`, result: s.students },
        ], { merge: [1, 3] });
    }
    totalRow("Total", from, analysis.overall, undefined, [1, 3]);
    r++;

    // --- Domain-wise ---
    sectionTitle("Domain-wise analysis");
    tableHeader(["Domain", "Central Activities", "Club Activities", "Total Activities", "Students Participated"]);
    from = r;
    for (const d of analysis.domains) {
        const key = `$A${r}`;
        tableRow([
            d.name,
            { formula: `COUNTIF(${ref("central", COL.domain)},${key})`, result: d.central },
            { formula: `COUNTIF(${ref("club", COL.domain)},${key})`, result: d.club },
            { formula: `B${r}+C${r}`, result: d.total },
            {
                formula: `SUMIF(${ref("central", COL.domain)},${key},${ref("central", COL.students)})+SUMIF(${ref("club", COL.domain)},${key},${ref("club", COL.students)})`,
                result: d.students,
            },
        ]);
    }
    totalRow("Total", from, analysis.overall, [
        sum("B", from, r - 1, analysis.central.total), sum("C", from, r - 1, analysis.clubs.total),
    ]);
    r++;

    // --- Month-wise, for a semester or an academic year ---
    if (analysis.months.length > 0) {
        sectionTitle("Month-wise analysis");
        tableHeader(["Month", "Central Activities", "Club Activities", "Total Activities", "Students Participated"]);
        from = r;
        for (const m of analysis.months) {
            const [year, month] = m.month.split("-").map(Number);
            // DATE() accepts month 13 as January of the next year.
            const within = (kind: "central" | "club") =>
                `${ref(kind, COL.date)},">="&DATE(${year},${month},1),${ref(kind, COL.date)},"<"&DATE(${year},${month + 1},1)`;
            tableRow([
                m.name,
                { formula: `COUNTIFS(${within("central")})`, result: m.central },
                { formula: `COUNTIFS(${within("club")})`, result: m.club },
                { formula: `B${r}+C${r}`, result: m.total },
                {
                    formula: `SUMIFS(${ref("central", COL.students)},${within("central")})+SUMIFS(${ref("club", COL.students)},${within("club")})`,
                    result: m.students,
                },
            ]);
        }
        totalRow("Total", from, analysis.overall, [
            sum("B", from, r - 1, analysis.central.total), sum("C", from, r - 1, analysis.clubs.total),
        ]);
        r++;
    }

    // --- Club-wise ---
    if (analysis.clubStats.length > 0) {
        sectionTitle("Club-wise analysis");
        tableHeader(["Club Name", "Domain", "", "Activities Completed", "Students Participated"], [2, 3]);
        from = r;
        for (const c of analysis.clubStats) {
            const match = `${ref("club", COL.club)},$A${r},${ref("club", COL.domain)},$B${r}`;
            tableRow([
                c.name, c.domain, "",
                { formula: `COUNTIFS(${match})`, result: c.total },
                { formula: `SUMIFS(${ref("club", COL.students)},${match})`, result: c.students },
            ], { merge: [2, 3] });
        }
        totalRow("Total", from, analysis.clubs, undefined, [2, 3]);
        r++;
    }

    // --- Point-wise summary ---
    if (analysis.summary.length > 0) sectionTitle(`Detailed summary of ${period.label}`);
    for (const section of analysis.summary) {
        sheet.mergeCells(r, 1, r, COLUMNS);
        const heading = sheet.getCell(r, 1);
        heading.value = section.heading;
        heading.font = { bold: true, color: { argb: WHITE } };
        heading.fill = solid(RED);
        heading.alignment = { vertical: "middle", indent: 1 };
        sheet.getRow(r).height = 22;
        r++;
        section.points.forEach((point, i) => {
            sheet.mergeCells(r, 1, r, COLUMNS);
            const cell = sheet.getCell(r, 1);
            cell.value = `${i + 1}. ${point}`;
            cell.font = { color: { argb: INK } };
            cell.alignment = { vertical: "middle", wrapText: true, indent: 1 };
            cell.border = BOX;
            sheet.getRow(r).height = rowHeight(wrappedLines(`${i + 1}. ${point}`, totalWidth));
            r++;
        });
        r++;
    }
}

/** `siteUrl` is this site's address, used to complete the report links. */
export async function buildConsolidatedWorkbook(data: ConsolidatedMonthlyData, siteUrl: string): Promise<Workbook> {
    const period = periodOf(data);
    const range = periodRange(period);
    const subtitle = range ? `${period.label} (${range})` : period.label;
    const ExcelJS = (await import("exceljs")).default;
    const workbook = new ExcelJS.Workbook();
    workbook.created = new Date();
    workbook.calcProperties.fullCalcOnLoad = true;
    addAnalyticsSheet(workbook, data, period, subtitle);
    addActivitySheet(workbook, CENTRAL_SHEET, subtitle, CENTRAL_COLUMNS, data.central, siteUrl);
    addActivitySheet(workbook, CLUB_SHEET, subtitle, CLUB_COLUMNS, data.clubs, siteUrl);
    return workbook;
}

/** e.g. Consolidated_Monthly_Sheet_August_2026.xlsx, Consolidated_Sheet_Odd_Semester_2026-27.xlsx */
export const consolidatedFileName = (period: SheetPeriod) =>
    `Consolidated_${period.kind === "month" ? "Monthly_" : ""}Sheet_${period.label.replace(/\s+/g, "_")}.xlsx`;
