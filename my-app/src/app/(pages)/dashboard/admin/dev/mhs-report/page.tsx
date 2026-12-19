"use client";
import { useState, useEffect, useCallback, Fragment } from "react";
import { useRouter } from "next/navigation";
import {
    FiFileText, FiRefreshCw, FiDownload, FiChevronDown, FiChevronRight, FiAlertTriangle, FiDatabase,
} from "react-icons/fi";
import { toast } from "sonner";
import type { MhsClubStatus, MhsReport } from "@/lib/mhsReportTypes";

const API = "/api/dashboard/admin/dev/mhs-report";
const BRAND = "#970003";

const STATUS_STYLE: Record<MhsClubStatus, { label: string; cls: string }> = {
    active: { label: "Active", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
    listing_only: { label: "Listing only", cls: "bg-amber-50 text-amber-800 border-amber-200" },
    inactive: { label: "Inactive", cls: "bg-red-50 text-red-700 border-red-200" },
};

const pct = (n: number, d: number) => (d > 0 ? Math.round((n / d) * 100) : 0);

function fmtStamp(iso: string) {
    return new Date(iso).toLocaleString("en-IN", {
        day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit",
        hour12: true, timeZone: "Asia/Kolkata",
    }) + " IST";
}

export default function MhsReportPage() {
    const router = useRouter();
    const [hasAccess, setHasAccess] = useState<boolean | null>(null);
    const [report, setReport] = useState<MhsReport | null>(null);
    const [fetching, setFetching] = useState(false);
    const [downloading, setDownloading] = useState(false);
    const [open, setOpen] = useState<Record<string, boolean>>({});

    const checkAccess = useCallback(async () => {
        try {
            const res = await fetch("/api/auth/me");
            if (!res.ok) { setHasAccess(false); router.push("/dashboard/admin"); return; }
            const data = await res.json();
            const envUsers = process.env.NEXT_PUBLIC_DEV_USERNAME ? process.env.NEXT_PUBLIC_DEV_USERNAME.split(",") : [];
            const defaultUsers = ["2300032048", "2400030188", "240030188"];
            const devUsernames = [...new Set([...envUsers, ...defaultUsers])].map((u) => u.trim());
            const devOk = devUsernames.includes(data.user.username);
            setHasAccess(devOk);
            if (!devOk) router.push("/dashboard/admin");
        } catch {
            setHasAccess(false);
            router.push("/dashboard/admin");
        }
    }, [router]);

    useEffect(() => { checkAccess(); }, [checkAccess]);

    // Always hits the database: no browser or Next.js caching.
    const fetchLatest = async (): Promise<MhsReport | null> => {
        const res = await fetch(`${API}?t=${Date.now()}`, { cache: "no-store" });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
            toast.error(data.error || "Failed to fetch MHS data");
            return null;
        }
        setReport(data as MhsReport);
        return data as MhsReport;
    };

    const handleFetch = async () => {
        setFetching(true);
        try {
            const r = await fetchLatest();
            if (r) toast.success(`Fetched ${r.summary.clubs} MHS clubs across ${r.summary.departments} departments`);
        } catch {
            toast.error("Failed to fetch MHS data");
        } finally {
            setFetching(false);
        }
    };

    const handleDownload = async () => {
        setDownloading(true);
        try {
            // Re-fetch right before building so the PDF is never stale.
            const fresh = await fetchLatest();
            if (!fresh) return;
            const { generateMhsReportPdf, mhsReportFileName } = await import("@/lib/mhsReportPdf");
            const doc = await generateMhsReportPdf(fresh);
            doc.save(mhsReportFileName(fresh));
            toast.success("MHS report downloaded");
        } catch (e) {
            console.error(e);
            toast.error("Failed to generate the PDF");
        } finally {
            setDownloading(false);
        }
    };

    if (hasAccess === null) {
        return (
            <div className="flex items-center justify-center h-64">
                <div className="w-5 h-5 border-2 border-gray-300 border-t-gray-700 rounded-full animate-spin" />
            </div>
        );
    }
    if (!hasAccess) return null;

    const s = report?.summary;
    const kpis = s ? [
        { label: "Departments", value: s.departments },
        { label: "MHS Clubs", value: s.clubs },
        { label: "Active Clubs", value: `${s.activeClubs}`, sub: `${pct(s.activeClubs, s.clubs)}% of clubs` },
        { label: "Registered Students", value: s.students.toLocaleString("en-IN"), sub: `${pct(s.students, s.capacity)}% seat fill` },
        { label: "Activities Listed", value: s.listed, sub: s.pendingApproval ? `+${s.pendingApproval} pending approval` : undefined },
        { label: "Activities Completed", value: s.completed, sub: `${pct(s.completed, s.listed)}% completion` },
        { label: "Upcoming", value: s.upcoming, sub: s.awaiting ? `${s.awaiting} past date, not closed` : undefined },
        { label: "Clubs Without Lead", value: s.clubsWithoutLead, warn: s.clubsWithoutLead > 0 },
    ] : [];

    return (
        <div className="max-w-6xl mx-auto p-6 space-y-6">
            <div>
                <div className="flex items-center gap-3">
                    <FiFileText size={20} style={{ color: BRAND }} />
                    <h1 className="text-[17px] font-semibold text-gray-900">MHS Report</h1>
                </div>
                <p className="text-[13px] text-gray-500 mt-1">
                    Department-wise and club-wise status of MHS Dept. Clubs: registered students, activities listed and completed, and club leads.
                </p>
            </div>

            <div className="bg-white border border-gray-200 rounded-md p-5 flex flex-col sm:flex-row sm:items-center gap-4 justify-between">
                <div className="text-[13px]">
                    {report ? (
                        <>
                            <p className="text-gray-900 font-medium">Data fetched {fmtStamp(report.generatedAt)}</p>
                            <p className="text-gray-500 text-[12px] mt-0.5">Download PDF fetches the latest data again before building the report.</p>
                        </>
                    ) : (
                        <>
                            <p className="text-gray-900 font-medium">No data loaded yet</p>
                            <p className="text-gray-500 text-[12px] mt-0.5">Fetch the current data to preview it, or download the PDF directly.</p>
                        </>
                    )}
                </div>
                <div className="flex gap-2 shrink-0">
                    <button
                        onClick={handleFetch}
                        disabled={fetching || downloading}
                        className="h-10 px-4 rounded-md text-[13px] font-medium border border-gray-300 text-gray-800 bg-white hover:bg-gray-50 flex items-center gap-2 disabled:opacity-50"
                    >
                        <FiRefreshCw size={14} className={fetching ? "animate-spin" : ""} />
                        {report ? "Refresh data" : "Fetch current data"}
                    </button>
                    <button
                        onClick={handleDownload}
                        disabled={fetching || downloading}
                        className="h-10 px-4 rounded-md text-[13px] font-medium text-white flex items-center gap-2 disabled:opacity-50 hover:opacity-90"
                        style={{ background: BRAND }}
                    >
                        {downloading ? <FiRefreshCw size={14} className="animate-spin" /> : <FiDownload size={14} />}
                        {downloading ? "Preparing PDF..." : "Download PDF"}
                    </button>
                </div>
            </div>

            {!report && !fetching && (
                <div className="border border-dashed border-gray-300 rounded-md p-10 text-center text-[13px] text-gray-500">
                    <FiDatabase size={22} className="mx-auto mb-2 text-gray-400" />
                    Click <span className="font-medium text-gray-700">Fetch current data</span> to load the MHS clubs overview.
                </div>
            )}

            {report && s && (
                <>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                        {kpis.map((k) => (
                            <div key={k.label} className="bg-white border border-gray-200 rounded-md p-4 relative overflow-hidden">
                                <div className="absolute top-0 left-0 right-0 h-1" style={{ background: BRAND }} />
                                <p className={`text-xl font-semibold ${k.warn ? "text-red-700" : "text-gray-900"}`}>{k.value}</p>
                                <p className="text-[11px] uppercase tracking-wide text-gray-500 mt-1">{k.label}</p>
                                {k.sub && <p className="text-[11px] text-gray-400 mt-0.5">{k.sub}</p>}
                            </div>
                        ))}
                    </div>

                    <div className="bg-white border border-gray-200 rounded-md overflow-hidden">
                        <div className="px-4 py-3 border-b border-gray-100">
                            <h2 className="text-[14px] font-semibold text-gray-900">Departments</h2>
                            <p className="text-[12px] text-gray-500">Click a department to see its clubs.</p>
                        </div>
                        <div className="overflow-x-auto">
                            <table className="w-full text-[12.5px]">
                                <thead>
                                    <tr className="text-white text-left" style={{ background: BRAND }}>
                                        <th className="px-3 py-2 font-medium">Department</th>
                                        <th className="px-3 py-2 font-medium text-center">Clubs</th>
                                        <th className="px-3 py-2 font-medium text-center">Active</th>
                                        <th className="px-3 py-2 font-medium text-center">Listing only</th>
                                        <th className="px-3 py-2 font-medium text-center">Inactive</th>
                                        <th className="px-3 py-2 font-medium text-center">Students</th>
                                        <th className="px-3 py-2 font-medium text-center">Listed</th>
                                        <th className="px-3 py-2 font-medium text-center">Completed</th>
                                        <th className="px-3 py-2 font-medium text-center">Upcoming</th>
                                        <th className="px-3 py-2 font-medium text-center">No lead</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {report.departments.map((d) => {
                                        const isOpen = !!open[d.name];
                                        const t = d.totals;
                                        return (
                                            <Fragment key={d.name}>
                                                <tr
                                                    onClick={() => setOpen((o) => ({ ...o, [d.name]: !o[d.name] }))}
                                                    className="border-t border-gray-100 cursor-pointer hover:bg-red-50/40"
                                                >
                                                    <td className="px-3 py-2 font-medium text-gray-900">
                                                        <span className="inline-flex items-center gap-1.5">
                                                            {isOpen ? <FiChevronDown size={14} /> : <FiChevronRight size={14} />}
                                                            {d.name}
                                                        </span>
                                                    </td>
                                                    <td className="px-3 py-2 text-center">{t.clubs}</td>
                                                    <td className="px-3 py-2 text-center text-emerald-700">{t.activeClubs}</td>
                                                    <td className="px-3 py-2 text-center text-amber-700">{t.listingOnlyClubs}</td>
                                                    <td className="px-3 py-2 text-center text-red-700">{t.inactiveClubs}</td>
                                                    <td className="px-3 py-2 text-center">{t.students} <span className="text-gray-400">/ {t.capacity}</span></td>
                                                    <td className="px-3 py-2 text-center">{t.listed}</td>
                                                    <td className="px-3 py-2 text-center">{t.completed}</td>
                                                    <td className="px-3 py-2 text-center">{t.upcoming}</td>
                                                    <td className={`px-3 py-2 text-center ${t.clubsWithoutLead ? "text-red-700 font-semibold" : ""}`}>{t.clubsWithoutLead}</td>
                                                </tr>
                                                {isOpen && (
                                                    <tr className="bg-gray-50/60">
                                                        <td colSpan={10} className="px-3 py-3">
                                                            <table className="w-full text-[12px] bg-white border border-gray-200 rounded">
                                                                <thead>
                                                                    <tr className="text-left text-gray-500 border-b border-gray-200">
                                                                        <th className="px-3 py-1.5 font-medium">Club</th>
                                                                        <th className="px-3 py-1.5 font-medium text-center">Students</th>
                                                                        <th className="px-3 py-1.5 font-medium text-center">Listed</th>
                                                                        <th className="px-3 py-1.5 font-medium text-center">Completed</th>
                                                                        <th className="px-3 py-1.5 font-medium text-center">Upcoming</th>
                                                                        <th className="px-3 py-1.5 font-medium">Status</th>
                                                                        <th className="px-3 py-1.5 font-medium">Club lead</th>
                                                                    </tr>
                                                                </thead>
                                                                <tbody>
                                                                    {d.clubs.map((c) => (
                                                                        <tr key={c.id} className="border-t border-gray-100 align-top">
                                                                            <td className="px-3 py-1.5">
                                                                                <p className="text-gray-900">{c.name}</p>
                                                                                <p className="text-[11px] text-gray-400">{c.id}</p>
                                                                            </td>
                                                                            <td className="px-3 py-1.5 text-center">{c.students} <span className="text-gray-400">/ {c.memberLimit}</span></td>
                                                                            <td className="px-3 py-1.5 text-center">{c.listed}</td>
                                                                            <td className="px-3 py-1.5 text-center">{c.completed}</td>
                                                                            <td className="px-3 py-1.5 text-center">{c.upcoming}</td>
                                                                            <td className="px-3 py-1.5">
                                                                                <span className={`inline-block text-[11px] px-2 py-0.5 rounded border ${STATUS_STYLE[c.status].cls}`}>
                                                                                    {STATUS_STYLE[c.status].label}
                                                                                </span>
                                                                            </td>
                                                                            <td className="px-3 py-1.5">
                                                                                {c.leads.length ? (
                                                                                    c.leads.map((l) => (
                                                                                        <p key={l.username} className="text-gray-800">
                                                                                            {l.name} <span className="text-gray-400">({l.username}){l.primary ? "" : " · additional club"}</span>
                                                                                        </p>
                                                                                    ))
                                                                                ) : (
                                                                                    <span className="inline-flex items-center gap-1 text-red-700 italic">
                                                                                        <FiAlertTriangle size={12} /> Club lead not assigned yet
                                                                                    </span>
                                                                                )}
                                                                            </td>
                                                                        </tr>
                                                                    ))}
                                                                </tbody>
                                                            </table>
                                                        </td>
                                                    </tr>
                                                )}
                                            </Fragment>
                                        );
                                    })}
                                </tbody>
                                <tfoot>
                                    <tr className="border-t-2 border-gray-200 bg-red-50/50 font-semibold" style={{ color: BRAND }}>
                                        <td className="px-3 py-2">Total</td>
                                        <td className="px-3 py-2 text-center">{s.clubs}</td>
                                        <td className="px-3 py-2 text-center">{s.activeClubs}</td>
                                        <td className="px-3 py-2 text-center">{s.listingOnlyClubs}</td>
                                        <td className="px-3 py-2 text-center">{s.inactiveClubs}</td>
                                        <td className="px-3 py-2 text-center">{s.students}</td>
                                        <td className="px-3 py-2 text-center">{s.listed}</td>
                                        <td className="px-3 py-2 text-center">{s.completed}</td>
                                        <td className="px-3 py-2 text-center">{s.upcoming}</td>
                                        <td className="px-3 py-2 text-center">{s.clubsWithoutLead}</td>
                                    </tr>
                                </tfoot>
                            </table>
                        </div>
                    </div>
                </>
            )}
        </div>
    );
}
