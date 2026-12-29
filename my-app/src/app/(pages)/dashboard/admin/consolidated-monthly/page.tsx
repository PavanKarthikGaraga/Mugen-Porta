"use client";
import { useEffect, useMemo, useState } from "react";
import { FiCalendar, FiDownload, FiEye, FiRefreshCw } from "react-icons/fi";
import { toast } from "sonner";
import {
    academicYearLabel, academicYearMonths, academicYearOf, analysePeriod, dateLabel, FIRST_ACADEMIC_YEAR,
    monthLabel, periodOf, STATUS_DONE, type ConsolidatedActivity, type ConsolidatedMonthlyData,
} from "@/lib/consolidatedMonthly";

const BRAND = "#970003";
const MAX_STALLED_ROUNDS = 3;

type ReportType = "month" | "semester" | "year";
type Semester = "odd" | "even";

interface Selection {
    type: ReportType;
    /** Start of the academic year: 2026 for 2026-27. */
    year: number;
    /** Position in the academic year, July = 0. */
    monthIndex: number;
    semester: Semester;
    currentYear: number;
}

/** Period id understood by the API, see parsePeriod(). */
function periodId(s: Selection): string {
    if (s.type === "month") return academicYearMonths(s.year)[s.monthIndex];
    return `${academicYearLabel(s.year)}-${s.type === "year" ? "year" : s.semester}`;
}

type Tab = "analytics" | "central" | "clubs";

function ActivityTable({ rows, showClub }: { rows: ConsolidatedActivity[]; showClub: boolean }) {
    if (rows.length === 0) {
        return <p className="py-12 text-center text-[13px] text-gray-500">No activities in this period.</p>;
    }
    return (
        <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
                <thead>
                    <tr className="text-left text-white" style={{ backgroundColor: BRAND }}>
                        <th className="px-3 py-2.5 font-medium">S.No</th>
                        <th className="px-3 py-2.5 font-medium min-w-[160px]">Activity Name</th>
                        <th className="px-3 py-2.5 font-medium">Date</th>
                        <th className="px-3 py-2.5 font-medium">Status</th>
                        <th className="px-3 py-2.5 font-medium">Domain</th>
                        {showClub && <th className="px-3 py-2.5 font-medium min-w-[110px]">Club Name</th>}
                        <th className="px-3 py-2.5 font-medium text-right">Students</th>
                        <th className="px-3 py-2.5 font-medium min-w-[240px]">Outcomes</th>
                        <th className="px-3 py-2.5 font-medium whitespace-nowrap">Report Link</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-red-100">
                    {rows.map((a, i) => (
                        <tr key={a.code} className="align-top text-gray-700">
                            <td className="px-3 py-2.5">{i + 1}</td>
                            <td className="px-3 py-2.5 font-medium text-gray-900">{a.title}</td>
                            <td className="px-3 py-2.5 whitespace-nowrap">{dateLabel(a.date)}</td>
                            <td className="px-3 py-2.5 whitespace-nowrap font-medium text-gray-900">{STATUS_DONE}</td>
                            <td className="px-3 py-2.5 whitespace-nowrap">{a.domain}</td>
                            {showClub && <td className="px-3 py-2.5">{a.club}</td>}
                            <td className="px-3 py-2.5 text-right tabular-nums">{a.students?.toLocaleString("en-IN") ?? "-"}</td>
                            <td className="px-3 py-2.5 whitespace-pre-line">{a.gist}</td>
                            <td className="px-3 py-2.5 whitespace-nowrap">
                                {a.reportUrl
                                    ? <a href={a.reportUrl} target="_blank" rel="noopener noreferrer" className="font-medium text-[#970003] underline">View Report</a>
                                    : <span className="text-gray-500">Not available</span>}
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

interface StatsRow { name: string; central: number; club: number; total: number; students: number }

function StatsTable({ label, rows, total }: { label: string; rows: StatsRow[]; total: StatsRow }) {
    return (
        <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
                <thead>
                    <tr className="text-white" style={{ backgroundColor: BRAND }}>
                        {[label, "Central", "Club", "Total", "Students"].map((h, i) => (
                            <th key={h} className={`px-3 py-2.5 font-medium ${i === 0 ? "text-left" : "text-right"}`}>{h}</th>
                        ))}
                    </tr>
                </thead>
                <tbody className="divide-y divide-red-100">
                    {[...rows, total].map((d, i) => (
                        <tr key={d.name} className={i === rows.length ? "font-semibold text-[#970003] bg-red-50" : "text-gray-700"}>
                            <td className="px-3 py-2">{d.name}</td>
                            {[d.central, d.club, d.total, d.students].map((v, j) => (
                                <td key={j} className="px-3 py-2 text-right tabular-nums">{v.toLocaleString("en-IN")}</td>
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

export default function ConsolidatedMonthlyPage() {
    // Set after mount: this page is pre-rendered at build time, so reading the
    // date during render would leave the dropdowns showing the build month.
    const [selection, setSelection] = useState<Selection | null>(null);
    const [data, setData] = useState<ConsolidatedMonthlyData | null>(null);
    const [busy, setBusy] = useState<"preview" | "excel" | null>(null);
    /** Set only while reports are being analysed for the first time. */
    const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
    const [tab, setTab] = useState<Tab>("analytics");

    useEffect(() => {
        const now = new Date();
        const month = now.getMonth() + 1;
        const year = Math.max(FIRST_ACADEMIC_YEAR, academicYearOf(now.getFullYear(), month));
        setSelection({
            type: "month", year, currentYear: year,
            monthIndex: (month + 5) % 12,
            semester: month >= 7 && month <= 11 ? "odd" : "even",
        });
    }, []);

    const analysis = useMemo(() => (data ? analysePeriod(data) : null), [data]);

    const load = async (): Promise<ConsolidatedMonthlyData | null> => {
        if (!selection) return null;
        const selected = periodId(selection);
        const call = async (method: "GET" | "POST") => {
            const res = await fetch(`/api/dashboard/admin/consolidated-monthly?period=${selected}`, { method, cache: "no-store" });
            const body = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(body.error || "Failed to load the activities. Please try again.");
            return body;
        };
        let fresh: ConsolidatedMonthlyData = await call("GET");
        const total = fresh.central.length + fresh.clubs.length;
        if (total === 0) {
            setData(null);
            toast.info(`No activities with a generated report in ${periodOf(fresh).label}`);
            return null;
        }
        // Each report is analysed once and saved, so this only runs for new or edited reports.
        if (fresh.pending > 0) {
            try {
                let pending = fresh.pending;
                let stalled = 0;
                while (pending > 0) {
                    setProgress({ done: total - pending, total });
                    const left: number = (await call("POST")).pending;
                    stalled = left < pending ? 0 : stalled + 1;
                    if (stalled === MAX_STALLED_ROUNDS) {
                        throw new Error("The AI service is slow right now. The outcomes written so far are saved; try again in a minute to continue.");
                    }
                    pending = left;
                }
            } finally {
                setProgress(null);
            }
            fresh = await call("GET");
            // A report was edited meanwhile: never export an activity without its outcomes.
            if (fresh.pending > 0) throw new Error("Some reports changed while they were being analysed. Please try again.");
        }
        setData(fresh);
        return fresh;
    };

    const preview = async () => {
        setBusy("preview");
        try {
            await load();
        } catch (e: any) {
            toast.error(e?.message || "Failed to load the activities");
        } finally {
            setBusy(null);
        }
    };

    const generate = async () => {
        setBusy("excel");
        try {
            // Always re-fetched so a report generated since the preview is counted.
            const source = await load();
            if (!source) return;
            const [{ buildConsolidatedWorkbook, consolidatedFileName }, { downloadWorkbook }] = await Promise.all([
                import("@/lib/consolidatedMonthlyExcel"),
                import("@/lib/excelExport"),
            ]);
            const period = periodOf(source);
            await downloadWorkbook(await buildConsolidatedWorkbook(source, window.location.origin), consolidatedFileName(period));
            toast.success(`${period.label} sheet downloaded`);
        } catch (e: any) {
            console.error(e);
            toast.error(e?.message || "Failed to generate the Excel sheet");
        } finally {
            setBusy(null);
        }
    };

    if (!selection) {
        return (
            <div className="flex items-center justify-center h-64">
                <div className="w-5 h-5 border-2 border-gray-300 border-t-[#970003] rounded-full animate-spin" />
            </div>
        );
    }

    const select = (change: Partial<Selection>) => setSelection({ ...selection, ...change });
    // Newest first. A new academic year is added by itself every July.
    const years = Array.from({ length: selection.currentYear - FIRST_ACADEMIC_YEAR + 1 }, (_, i) => selection.currentYear - i);
    const selectClass = "h-10 w-full sm:w-52 px-3 rounded-md border border-gray-300 bg-white text-[13px] text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#970003]/40";
    const tabs: { key: Tab; label: string }[] = data ? [
        { key: "analytics", label: "Analytics" },
        { key: "central", label: `Central Activities (${data.central.length})` },
        { key: "clubs", label: `Club Activities (${data.clubs.length})` },
    ] : [];

    return (
        <div className="max-w-[1400px] mx-auto space-y-6">
            <div className="rounded-lg px-5 py-5 text-white" style={{ backgroundColor: BRAND }}>
                <h1 className="text-[18px] font-semibold flex items-center gap-2">
                    <FiCalendar size={20} /> Consolidated Monthly Sheet
                </h1>
                <p className="text-[13px] text-white/85 mt-1">
                    Central and club activities of a month, semester or academic year in one Excel workbook, with analytics and a point-wise summary.
                </p>
            </div>

            <div className="bg-white border border-gray-200 rounded-lg p-5 flex flex-col sm:flex-row sm:items-end gap-4 flex-wrap">
                <label className="text-[12px] font-medium text-gray-600 space-y-1.5">
                    <span className="block">Report For</span>
                    <select value={selection.type} onChange={(e) => select({ type: e.target.value as ReportType })} disabled={busy !== null} className={selectClass}>
                        <option value="month">Month</option>
                        <option value="semester">Semester</option>
                        <option value="year">Whole Academic Year</option>
                    </select>
                </label>
                <label className="text-[12px] font-medium text-gray-600 space-y-1.5">
                    <span className="block">Academic Year</span>
                    <select value={selection.year} onChange={(e) => select({ year: Number(e.target.value) })} disabled={busy !== null} className={selectClass}>
                        {years.map((y) => <option key={y} value={y}>{academicYearLabel(y)}</option>)}
                    </select>
                </label>
                {selection.type === "month" && (
                    <label className="text-[12px] font-medium text-gray-600 space-y-1.5">
                        <span className="block">Month</span>
                        <select value={selection.monthIndex} onChange={(e) => select({ monthIndex: Number(e.target.value) })} disabled={busy !== null} className={selectClass}>
                            {academicYearMonths(selection.year).map((m, i) => <option key={m} value={i}>{monthLabel(m)}</option>)}
                        </select>
                    </label>
                )}
                {selection.type === "semester" && (
                    <label className="text-[12px] font-medium text-gray-600 space-y-1.5">
                        <span className="block">Semester</span>
                        <select value={selection.semester} onChange={(e) => select({ semester: e.target.value as Semester })} disabled={busy !== null} className={selectClass}>
                            <option value="odd">Odd (July to November)</option>
                            <option value="even">Even (December to April)</option>
                        </select>
                    </label>
                )}
                <button
                    onClick={generate}
                    disabled={busy !== null}
                    className="h-10 px-4 rounded-md text-[13px] font-medium text-white flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-50"
                    style={{ backgroundColor: BRAND }}
                >
                    {busy === "excel" ? <FiRefreshCw size={14} className="animate-spin" /> : <FiDownload size={14} />}
                    Generate Excel
                </button>
                <button
                    onClick={preview}
                    disabled={busy !== null}
                    className="h-10 px-4 rounded-md text-[13px] font-medium border border-[#970003] text-[#970003] bg-white flex items-center justify-center gap-2 hover:bg-red-50 disabled:opacity-50"
                >
                    {busy === "preview" ? <FiRefreshCw size={14} className="animate-spin" /> : <FiEye size={14} />}
                    Preview
                </button>
            </div>

            {progress && (
                <div className="bg-white border border-gray-200 rounded-lg p-5" role="status">
                    <div className="flex items-center justify-between gap-4 text-[13px]">
                        <p className="font-medium text-gray-900">Reading the activity reports and writing the outcomes</p>
                        <p className="text-gray-600 tabular-nums">{progress.done} of {progress.total}</p>
                    </div>
                    <div className="mt-3 h-2 rounded-full bg-red-50 overflow-hidden">
                        <div
                            className="h-full rounded-full transition-[width] duration-500"
                            style={{ width: `${Math.max(3, (progress.done / progress.total) * 100)}%`, backgroundColor: BRAND }}
                        />
                    </div>
                    <p className="mt-3 text-[12px] text-gray-500">
                        This happens once for each report. The results are saved, so the next download is immediate. Keep this page open.
                    </p>
                </div>
            )}

            {data && analysis && (
                <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
                    <div className="px-5 pt-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-2 border-b border-gray-200">
                        <div className="flex gap-5 overflow-x-auto" role="tablist">
                            {tabs.map((t) => (
                                <button
                                    key={t.key}
                                    role="tab"
                                    aria-selected={tab === t.key}
                                    onClick={() => setTab(t.key)}
                                    className={`pb-3 text-[13px] font-medium whitespace-nowrap border-b-2 ${tab === t.key ? "border-[#970003] text-[#970003]" : "border-transparent text-gray-500 hover:text-gray-800"}`}
                                >
                                    {t.label}
                                </button>
                            ))}
                        </div>
                        <p className="pb-3 text-[13px] font-semibold text-gray-900">{periodOf(data).label}</p>
                    </div>

                    {tab === "central" && <ActivityTable rows={data.central} showClub={false} />}
                    {tab === "clubs" && <ActivityTable rows={data.clubs} showClub />}
                    {tab === "analytics" && (
                        <div className="p-5 space-y-6">
                            <StatsTable label="Domain" rows={analysis.domains} total={{ ...analysis.overall, central: analysis.central.total, club: analysis.clubs.total }} />
                            {analysis.months.length > 0 && (
                                <StatsTable label="Month" rows={analysis.months} total={{ ...analysis.overall, central: analysis.central.total, club: analysis.clubs.total }} />
                            )}
                            {analysis.summary.map((section) => (
                                <section key={section.heading}>
                                    <h2 className="text-[14px] font-semibold text-[#970003] mb-2">{section.heading}</h2>
                                    <ol className="list-decimal pl-5 space-y-1.5 text-[13px] text-gray-700">
                                        {section.points.map((p, i) => <li key={i}>{p}</li>)}
                                    </ol>
                                </section>
                            ))}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
