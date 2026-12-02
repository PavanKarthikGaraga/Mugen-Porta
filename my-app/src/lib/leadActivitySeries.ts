import pool from '@/lib/db';
import { getClubPrefix, clubAbbrCandidates, newSeriesPrefix } from '@/lib/clubPrefixes';

/**
 * Which category + activity-code series a club lead creates activities in.
 *
 * The Add Activity form used to make SAC leads pick a "sub-category" from the
 * series that already exist in their domain, filtered to their assigned
 * categories. A club with no activities yet (or no assigned categories) got
 * an empty list and could not create anything. This resolves it server-side,
 * from the club itself, the same way department clubs already worked:
 *
 *   1. Department / MHS clubs  -> category = club name, prefix from getClubPrefix
 *   2. Categories mapped to the club (club_category_mappings) or assigned to
 *      the lead, each with the code prefix its existing activities use
 *   3. Series of activities already mapped to the club (club_activity_mappings)
 *   4. Nothing yet -> category = club name, a new "TECH-ZOC-" style prefix
 *      that no other club's series uses
 *
 * The first entry is the default; leads that manage several clubs/series can
 * choose between the entries.
 */

export interface LeadSeries {
    category: string;
    code_prefix: string;
    club_name?: string;
    /** Domain the series belongs to (the owning club's domain). */
    domain?: string;
    activity_count: number;
}

const prefixOf = (code: string) => String(code || '').replace(/[0-9]+$/, '');

async function seriesForCategory(category: string, domain: string | null): Promise<{ prefix: string; count: number } | null> {
    const [rows]: any = await pool.execute(
        `SELECT code FROM activity_catalogue
         WHERE category = ? ${domain ? 'AND domain = ?' : ''} AND code REGEXP '[0-9]+$'`,
        domain ? [category, domain] : [category]
    );
    if (!rows.length) return null;
    const counts = new Map<string, number>();
    for (const r of rows as any[]) {
        const p = prefixOf(r.code);
        if (p) counts.set(p, (counts.get(p) || 0) + 1);
    }
    let best: { prefix: string; count: number } | null = null;
    for (const [prefix, count] of counts) if (!best || count > best.count) best = { prefix, count };
    return best;
}

/** A prefix for a new series that no other category is already using. */
async function freshPrefix(clubName: string, domain: string, category: string): Promise<string> {
    const candidates = clubAbbrCandidates(clubName);
    for (const abbr of candidates) {
        const prefix = newSeriesPrefix(domain, abbr);
        const [rows]: any = await pool.execute(
            `SELECT 1 FROM activity_catalogue WHERE code LIKE ? AND category <> ? LIMIT 1`,
            [`${prefix}%`, category]
        );
        if (!rows.length) return prefix;
    }
    // Every candidate taken: number the last one ("TECH-ZOC2-").
    const last = candidates[candidates.length - 1];
    for (let n = 2; n < 50; n++) {
        const prefix = newSeriesPrefix(domain, `${last}${n}`);
        const [rows]: any = await pool.execute(`SELECT 1 FROM activity_catalogue WHERE code LIKE ? LIMIT 1`, [`${prefix}%`]);
        if (!rows.length) return prefix;
    }
    return newSeriesPrefix(domain, last);
}

export async function getLeadActivitySeries(opts: {
    clubIds: string[];
    parentClubId: string | number | null;
    assignedCategories: string[];
}): Promise<LeadSeries[]> {
    const { clubIds, parentClubId, assignedCategories } = opts;
    if (!clubIds.length) return [];

    const ph = clubIds.map(() => '?').join(',');
    const [clubRows]: any = await pool.execute(`SELECT id, name, domain FROM clubs WHERE id IN (${ph})`, clubIds);
    const clubs = (clubRows as any[])
        .map(c => ({ id: String(c.id), name: String(c.name || ''), domain: String(c.domain || '') }))
        // parent club first
        .sort((a, b) => (a.id === String(parentClubId) ? -1 : b.id === String(parentClubId) ? 1 : 0));

    const out: LeadSeries[] = [];
    const seen = new Set<string>();
    const add = (s: LeadSeries) => {
        const key = `${s.category}|${s.code_prefix}`;
        if (!s.category || !s.code_prefix || seen.has(key)) return;
        seen.add(key);
        out.push(s);
    };

    for (const club of clubs) {
        const isDept = club.domain === 'DEPT. CLUBS' || club.domain === 'MHS. CLUBS';
        if (isDept) {
            const existing = await seriesForCategory(club.name, club.domain);
            add({
                category: club.name,
                code_prefix: existing?.prefix || getClubPrefix(club.name, club.domain),
                club_name: club.name,
                domain: club.domain,
                activity_count: existing?.count || 0,
            });
            continue;
        }

        const before = out.length;

        // Categories mapped to this club by admin (or auto-mapped on create).
        let mappedCats: string[] = [];
        try {
            const [rows]: any = await pool.execute(
                `SELECT category FROM club_category_mappings WHERE club_id = ? ORDER BY id ASC`,
                [club.id]
            );
            mappedCats = (rows as any[]).map(r => r.category).filter(Boolean);
        } catch { /* table may not exist yet */ }
        for (const cat of mappedCats) {
            const s = await seriesForCategory(cat, club.domain);
            add({
                category: cat,
                code_prefix: s?.prefix || await freshPrefix(club.name, club.domain, cat),
                club_name: club.name,
                domain: club.domain,
                activity_count: s?.count || 0,
            });
        }

        // Series of activities individually mapped to this club.
        if (out.length === before) {
            try {
                const [rows]: any = await pool.execute(
                    `SELECT ac.category, ac.code FROM club_activity_mappings m
                     JOIN activity_catalogue ac ON ac.code = m.activity_code
                     WHERE m.club_id = ? AND ac.domain = ? AND ac.category IS NOT NULL AND ac.category <> ''
                       AND ac.code REGEXP '[0-9]+$'`,
                    [club.id, club.domain]
                );
                const counts = new Map<string, { category: string; prefix: string; count: number }>();
                for (const r of rows as any[]) {
                    const prefix = prefixOf(r.code);
                    const key = `${r.category}|${prefix}`;
                    const cur = counts.get(key) || { category: r.category, prefix, count: 0 };
                    cur.count++;
                    counts.set(key, cur);
                }
                [...counts.values()]
                    .sort((a, b) => b.count - a.count)
                    .forEach(s => add({ category: s.category, code_prefix: s.prefix, club_name: club.name, domain: club.domain, activity_count: s.count }));
            } catch { /* table may not exist yet */ }
        }

        // Brand-new club: series named after the club.
        if (out.length === before) {
            const existing = await seriesForCategory(club.name, club.domain);
            add({
                category: club.name,
                code_prefix: existing?.prefix || await freshPrefix(club.name, club.domain, club.name),
                club_name: club.name,
                domain: club.domain,
                activity_count: existing?.count || 0,
            });
        }
    }

    // Legacy per-lead category assignments not already covered.
    for (const cat of assignedCategories || []) {
        if (out.some(s => s.category === cat)) continue;
        const s = await seriesForCategory(cat, null);
        if (s) add({ category: cat, code_prefix: s.prefix, activity_count: s.count });
    }

    return out;
}
