import type { Borders, Cell, Fill, Workbook, Worksheet } from "exceljs";
import {
    analyseMonth, monthLabel, outcomesText, statusLabel, STATUS_DONE, STATUS_PENDING,
    type ConsolidatedActivity, type ConsolidatedMonthlyData,
} from "@/lib/consolidatedMonthly";

const RED = "FF970003";
const RED_TINT = "FFFBEDED";
const WHITE = "FFFFFFFF";
const INK = "FF1F2937";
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
}

const COL = {
    sno: { header: "S.No", width: 7, value: (_a, i) => i + 1 },
    title: { header: "Activity Name", width: 42, value: (a) => a.title, wrap: true },
    date: { header: "Date", width: 14, value: (a) => new Date(`${a.date}T00:00:00Z`), numFmt: "dd-mmm-yyyy" },
    status: { header: "Status", width: 16, value: statusLabel },
    domain: { header: "Domain", width: 13, value: (a) => a.domain },
    club: { header: "Club Name", width: 26, value: (a) => a.club ?? "", wrap: true },
    students: { header: "No. of Students Participated", width: 16, value: (a) => a.students ?? "-", numFmt: "#,##0" },
    outcomes: { header: "Outcomes", width: 85, value: outcomesText, wrap: true },
} satisfies Record<string, ActivityColumn>;

const CENTRAL_COLUMNS: ActivityColumn[] = [COL.sno, COL.title, COL.date, COL.status, COL.domain, COL.students, COL.outcomes];
const CLUB_COLUMNS: ActivityColumn[] = [COL.sno, COL.title, COL.date, COL.status, COL.domain, COL.club, COL.students, COL.outcomes];

function addActivitySheet(
    workbook: Workbook, name: string, month: string, columns: ActivityColumn[], rows: ConsolidatedActivity[],
) {
    const sheet = workbook.addWorksheet(name, {
        views: [{ state: "frozen", xSplit: 2, ySplit: HEADER_ROW, showGridLines: false }],
        pageSetup: { orientation: "landscape", paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: `${HEADER_ROW}:${HEADER_ROW}` },
        properties: { tabColor: { argb: RED } },
    });
    columns.forEach((c, i) => { sheet.getColumn(i + 1).width = c.width; });
    titleRows(sheet, name, monthLabel(month), columns.length);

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
        cell.value = `No ${name.toLowerCase()} in ${monthLabel(month)}`;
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
            cell.value = value;
            cell.border = BOX;
            cell.font = { color: { argb: INK } };
            cell.alignment = c.wrap
                ? { vertical: "middle", wrapText: true }
                : { horizontal: "center", vertical: "middle" };
            if (c.numFmt) cell.numFmt = c.numFmt;
            if (index % 2 === 1) cell.fill = solid(RED_TINT);
            if (c.wrap) lines = Math.max(lines, wrappedLines(String(value), c.width));
            if (c === COL.status) {
                cell.font = { bold: true, color: { argb: a.completed ? INK : RED } };
                // The Analytics sheet counts this text, so only the two known values are allowed.
                cell.dataValidation = { type: "list", allowBlank: false, formulae: [`"${STATUS_DONE},${STATUS_PENDING}"`] };
            }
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

/**
 * Analytics sheet. Counts are formulas over the two activity sheets, so
 * correcting a status or a student count there updates the numbers here.
 */
function addAnalyticsSheet(workbook: Workbook, data: ConsolidatedMonthlyData) {
    const analysis = analyseMonth(data);
    const COLUMNS = 8;
    const sheet = workbook.addWorksheet(ANALYTICS_SHEET, {
        views: [{ state: "frozen", ySplit: 2, showGridLines: false }],
        pageSetup: { orientation: "landscape", paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
        properties: { tabColor: { argb: RED } },
    });
    const widths = [40, 16, 16, 16, 16, 16, 16, 20];
    widths.forEach((w, i) => { sheet.getColumn(i + 1).width = w; });
    const totalWidth = widths.reduce((a, b) => a + b, 0);
    titleRows(sheet, "Consolidated Monthly Activity Report", monthLabel(data.month), COLUMNS);

    const ref = (kind: "central" | "club", column: ActivityColumn) => kind === "central"
        ? columnRef(CENTRAL_SHEET, CENTRAL_COLUMNS, column, data.central.length)
        : columnRef(CLUB_SHEET, CLUB_COLUMNS, column, data.clubs.length);
    const done = `"${STATUS_DONE}"`;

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
            cell.numFmt = i === 6 ? "0%" : "#,##0";
            if (opts.total) cell.fill = solid(RED_TINT);
        });
        if (opts.merge) sheet.mergeCells(r, opts.merge[0], r, opts.merge[1]);
        const first = values[0];
        const firstWidth = opts.merge?.[0] === 1 ? widths[0] + widths[1] + widths[2] : widths[0];
        sheet.getRow(r).height = rowHeight(typeof first === "string" ? wrappedLines(first, firstWidth) : 1);
        r++;
    };
    const rate = (row: number, s: { total: number; completed: number }): Value => ({
        formula: `IF(D${row}=0,0,E${row}/D${row})`, result: s.total ? s.completed / s.total : 0,
    });
    const sum = (col: string, from: number, to: number, result: number): Value =>
        ({ formula: `SUM(${col}${from}:${col}${to})`, result });
    const minus = (row: number, s: { total: number; completed: number }): Value =>
        ({ formula: `D${row}-E${row}`, result: s.total - s.completed });
    const totalRow = (label: string, from: number, s: typeof analysis.overall, split?: [Value, Value], merge?: [number, number]) => {
        const to = r - 1;
        tableRow([
            label, split?.[0] ?? "", split?.[1] ?? "",
            sum("D", from, to, s.total), sum("E", from, to, s.completed), minus(r, s), rate(r, s), sum("H", from, to, s.students),
        ], { total: true, merge });
    };

    // --- Central vs club ---
    sectionTitle("Overall summary");
    tableHeader(["Activity Type", "", "", "Total Activities", "Completed", "Not Completed", "Completion %", "Students Participated"], [1, 3]);
    let from = r;
    for (const [kind, s] of [["central", analysis.central], ["club", analysis.clubs]] as const) {
        tableRow([
            s.name, "", "",
            { formula: `COUNTIF(${ref(kind, COL.status)},${done})+COUNTIF(${ref(kind, COL.status)},"${STATUS_PENDING}")`, result: s.total },
            { formula: `COUNTIF(${ref(kind, COL.status)},${done})`, result: s.completed },
            minus(r, s), rate(r, s),
            { formula: `SUM(${ref(kind, COL.students)})`, result: s.students },
        ], { merge: [1, 3] });
    }
    totalRow("Total", from, analysis.overall, undefined, [1, 3]);
    r++;

    // --- Domain-wise ---
    sectionTitle("Domain-wise analysis");
    tableHeader(["Domain", "Central Activities", "Club Activities", "Total Activities", "Completed", "Not Completed", "Completion %", "Students Participated"]);
    from = r;
    for (const d of analysis.domains) {
        const key = `$A${r}`;
        tableRow([
            d.name,
            { formula: `COUNTIF(${ref("central", COL.domain)},${key})`, result: d.central },
            { formula: `COUNTIF(${ref("club", COL.domain)},${key})`, result: d.club },
            { formula: `B${r}+C${r}`, result: d.total },
            {
                formula: `COUNTIFS(${ref("central", COL.domain)},${key},${ref("central", COL.status)},${done})+COUNTIFS(${ref("club", COL.domain)},${key},${ref("club", COL.status)},${done})`,
                result: d.completed,
            },
            minus(r, d), rate(r, d),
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

    // --- Club-wise ---
    if (analysis.clubStats.length > 0) {
        sectionTitle("Club-wise analysis");
        tableHeader(["Club Name", "Domain", "", "Total Activities", "Completed", "Not Completed", "Completion %", "Students Participated"], [2, 3]);
        from = r;
        for (const c of analysis.clubStats) {
            const match = `${ref("club", COL.club)},$A${r},${ref("club", COL.domain)},$B${r}`;
            tableRow([
                c.name, c.domain, "",
                { formula: `COUNTIFS(${match})`, result: c.total },
                { formula: `COUNTIFS(${match},${ref("club", COL.status)},${done})`, result: c.completed },
                minus(r, c), rate(r, c),
                { formula: `SUMIFS(${ref("club", COL.students)},${match})`, result: c.students },
            ], { merge: [2, 3] });
        }
        totalRow("Total", from, analysis.clubs, undefined, [2, 3]);
        r++;
    }

    // --- Point-wise summary ---
    if (analysis.summary.length > 0) sectionTitle(`Detailed summary of ${monthLabel(data.month)}`);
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

export async function buildConsolidatedWorkbook(data: ConsolidatedMonthlyData): Promise<Workbook> {
    const ExcelJS = (await import("exceljs")).default;
    const workbook = new ExcelJS.Workbook();
    workbook.created = new Date();
    workbook.calcProperties.fullCalcOnLoad = true;
    addAnalyticsSheet(workbook, data);
    addActivitySheet(workbook, CENTRAL_SHEET, data.month, CENTRAL_COLUMNS, data.central);
    addActivitySheet(workbook, CLUB_SHEET, data.month, CLUB_COLUMNS, data.clubs);
    return workbook;
}

export const consolidatedFileName = (month: string) =>
    `Consolidated_Monthly_Sheet_${monthLabel(month).replace(/\s+/g, "_")}.xlsx`;
