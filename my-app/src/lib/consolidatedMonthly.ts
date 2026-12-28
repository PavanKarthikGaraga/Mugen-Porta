/** One activity of the Consolidated Monthly Sheet. Only activities with a generated report are listed. */
export interface ConsolidatedActivity {
    code: string;
    title: string;
    /** YYYY-MM-DD */
    date: string;
    /** Empty while the AI has not decided the domain of a new central activity. */
    domain: string;
    /** Organizing club; null for central activities. */
    club: string | null;
    /** null when no participation figure is recorded. */
    students: number | null;
    /** Two lines written by the AI from the whole report: what happened, what students gained. Empty until analysed. */
    gist: string;
}

export interface ConsolidatedMonthlyData {
    /** YYYY-MM */
    month: string;
    central: ConsolidatedActivity[];
    clubs: ConsolidatedActivity[];
    /** Reports the AI has not analysed yet. */
    pending: number;
}

export const CLUB_DOMAINS = ["TEC", "LCH", "ESO", "IIE", "HWB"];
export const NO_CLUB = "Not assigned";
/** Every listed activity has a generated report, which is what makes it completed. */
export const STATUS_DONE = "Completed";

export const DOMAIN_NAMES: Record<string, string> = {
    TEC: "Technical",
    LCH: "Liberal Arts, Culture & Heritage",
    ESO: "Extension & Outreach",
    IIE: "Innovation, Incubation & Entrepreneurship",
    HWB: "Health & Wellness",
};
const DOMAIN_ORDER = [...CLUB_DOMAINS, "WDC"];
const OUTCOMES_PER_DOMAIN = 6;

export const domainLabel = (d: string) => (DOMAIN_NAMES[d] ? `${d} (${DOMAIN_NAMES[d]})` : d);

const domainRank = (d: string) => {
    const i = DOMAIN_ORDER.indexOf(d);
    return i === -1 ? 50 : i;
};

export function monthLabel(month: string): string {
    const [y, m] = month.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
}

export function dateLabel(date: string): string {
    return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-IN", {
        day: "2-digit", month: "short", year: "numeric", timeZone: "UTC",
    });
}

export interface GroupStats {
    name: string;
    total: number;
    students: number;
}

export interface DomainStats extends GroupStats {
    central: number;
    club: number;
}

export interface ClubStats extends GroupStats {
    domain: string;
}

export interface SummarySection {
    heading: string;
    points: string[];
}

export interface MonthlyAnalysis {
    central: GroupStats;
    clubs: GroupStats;
    overall: GroupStats;
    domains: DomainStats[];
    clubStats: ClubStats[];
    summary: SummarySection[];
}

const stats = (name: string, acts: ConsolidatedActivity[]): GroupStats => ({
    name,
    total: acts.length,
    students: acts.reduce((s, a) => s + (a.students ?? 0), 0),
});

const num = (n: number) => n.toLocaleString("en-IN");
const count = (n: number, one: string, many: string) => `${num(n)} ${n === 1 ? one : many}`;
const activities = (n: number) => count(n, "activity", "activities");
const students = (n: number) => count(n, "student", "students");

function joinList(items: string[]): string {
    if (items.length <= 1) return items.join("");
    return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

/** Items that share the highest value; empty when nothing is above zero. */
function leaders<T>(items: T[], value: (t: T) => number): T[] {
    const max = Math.max(0, ...items.map(value));
    return max === 0 ? [] : items.filter((i) => value(i) === max);
}

function groupBy<K, T>(items: T[], key: (t: T) => K): Map<K, T[]> {
    const map = new Map<K, T[]>();
    for (const item of items) {
        const k = key(item);
        const list = map.get(k);
        if (list) list.push(item);
        else map.set(k, [item]);
    }
    return map;
}

const withClub = (a: ConsolidatedActivity) =>
    a.club === NO_CLUB ? a.title : `${a.title} (${a.club ?? "Central"})`;

export function analyseMonth(data: ConsolidatedMonthlyData): MonthlyAnalysis {
    const all = [...data.central, ...data.clubs];
    const central = stats("Central Activities", data.central);
    const clubs = stats("Club Activities", data.clubs);
    const overall = stats("Total", all);

    const byDomain = groupBy(all, (a) => a.domain);
    // The five club domains are always listed, so a domain with no activity shows as 0.
    for (const d of CLUB_DOMAINS) if (!byDomain.has(d)) byDomain.set(d, []);
    const domains: DomainStats[] = [...byDomain]
        .map(([name, acts]) => {
            const club = acts.filter((a) => a.club !== null).length;
            return { ...stats(name, acts), club, central: acts.length - club };
        })
        .sort((a, b) => domainRank(a.name) - domainRank(b.name) || a.name.localeCompare(b.name));

    // Keyed in lower case because Excel's COUNTIF ignores case as well.
    const clubStats: ClubStats[] = [...groupBy(data.clubs, (a) => `${a.domain}|${(a.club ?? NO_CLUB).toLowerCase()}`).values()]
        .map((acts) => ({ ...stats(acts[0].club ?? NO_CLUB, acts), domain: acts[0].domain }))
        .sort((a, b) => domainRank(a.domain) - domainRank(b.domain) || b.total - a.total || a.name.localeCompare(b.name));

    return {
        central, clubs, overall, domains, clubStats,
        summary: buildSummary(data, { central, clubs, overall, domains, clubStats }, byDomain),
    };
}

function buildSummary(
    data: ConsolidatedMonthlyData,
    s: Omit<MonthlyAnalysis, "summary">,
    byDomain: Map<string, ConsolidatedActivity[]>,
): SummarySection[] {
    const all = [...data.central, ...data.clubs];
    if (all.length === 0) return [];
    const label = monthLabel(data.month);
    const { overall, central, clubs } = s;

    // --- Month overview ---
    const overview = [
        `${activities(overall.total)} completed in ${label}: ${num(central.total)} central and ${num(clubs.total)} club.`,
        `Total participation recorded: ${students(overall.students)} (${num(central.students)} in central and ${num(clubs.students)} in club activities). A student who joined several activities is counted once for each.`,
    ];
    const withCount = all.filter((a) => a.students !== null);
    if (withCount.length > 0) {
        overview.push(`Average participation: ${students(Math.round(overall.students / withCount.length))} per activity, across the ${activities(withCount.length)} with a recorded count.`);
    }
    const topActs = [...withCount].filter((a) => a.students! > 0).sort((a, b) => b.students! - a.students!).slice(0, 3);
    if (topActs.length > 0) {
        overview.push(`Highest participation: ${joinList(topActs.map((a) => `${withClub(a)} with ${students(a.students!)}`))}.`);
    }
    const topDomains = leaders(s.domains, (d) => d.total);
    if (topDomains.length > 0) {
        overview.push(`Most active domain: ${joinList(topDomains.map((d) => d.name))} with ${activities(topDomains[0].total)}${topDomains.length > 1 ? " each" : ""}.`);
    }
    const topClubs = leaders(s.clubStats.filter((c) => c.name !== NO_CLUB), (c) => c.total);
    if (topClubs.length > 0 && topClubs.length <= 3) {
        overview.push(`Most active club: ${joinList(topClubs.map((c) => c.name))} with ${activities(topClubs[0].total)}${topClubs.length > 1 ? " each" : ""}.`);
    }
    const busiest = leaders([...groupBy(all, (a) => a.date)], ([, acts]) => acts.length);
    if (busiest.length > 0 && busiest.length <= 3 && busiest[0][1].length > 1) {
        overview.push(`Busiest day: ${joinList(busiest.map(([d]) => dateLabel(d)))} with ${activities(busiest[0][1].length)}${busiest.length > 1 ? " each" : ""}.`);
    }

    // --- Domain-wise ---
    const domainPoints = s.domains.map((d) => {
        if (d.total === 0) return `${domainLabel(d.name)}: no activities this month.`;
        const split = d.central && d.club ? ` (${num(d.central)} central, ${num(d.club)} club)` : d.central ? " (central)" : " (club)";
        const top = [...(byDomain.get(d.name) ?? [])].filter((a) => a.students).sort((a, b) => b.students! - a.students!)[0];
        return `${domainLabel(d.name)}: ${activities(d.total)}${split}, ${students(d.students)}.`
            + (top ? ` Highest participation: ${withClub(top)}, ${students(top.students!)}.` : "");
    });

    const sections: SummarySection[] = [
        { heading: "Month overview", points: overview },
        { heading: "Domain-wise performance", points: domainPoints },
    ];

    // --- Learning outcomes ---
    // The best attended activities of each domain; the other two sheets have all of them.
    for (const d of s.domains) {
        const points = [...(byDomain.get(d.name) ?? [])]
            .filter((a) => a.gist)
            .sort((a, b) => (b.students ?? 0) - (a.students ?? 0))
            .slice(0, OUTCOMES_PER_DOMAIN)
            .map((a) => `${withClub(a)}: ${a.gist.replace("\n", " ")}`);
        if (points.length > 0) sections.push({ heading: `Learning outcomes: ${domainLabel(d.name)}`, points });
    }
    return sections;
}
