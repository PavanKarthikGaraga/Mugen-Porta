/**
 * The canonical SAMAM level ladder.
 *
 * These thresholds live in app/Data/activities-mock.ts (LEVELS), but that
 * file is a multi-megabyte mock catalogue — not something an API route
 * should pull in. Duplicated here as the lightweight server-side source of
 * truth so level, next level and progress are all computed from a student's
 * actual points rather than read from student_profiles.level_progress, a
 * column nothing keeps up to date (it reads 0 for everyone).
 */

export interface SamamLevel {
    id: string;
    name: string;
    creditsRequired: number;
}

export const SAMAM_LEVELS: SamamLevel[] = [
    { id: 'explorer',     name: 'Explorer',     creditsRequired: 0    },
    { id: 'foundation',   name: 'Foundation',   creditsRequired: 500  },
    { id: 'practitioner', name: 'Practitioner', creditsRequired: 1250 },
    { id: 'leader',       name: 'Leader',       creditsRequired: 2000 },
    { id: 'innovator',    name: 'Innovator',    creditsRequired: 3000 },
    { id: 'fellow',       name: 'Fellow',       creditsRequired: 4500 },
];

/** Level names in order. SAMAM tasks are mapped to one of these. */
export const LEVEL_NAMES: string[] = SAMAM_LEVELS.map(l => l.name);

export const LEVEL_ERROR = `Choose a level: ${LEVEL_NAMES.join(', ')}.`;

/** Canonical level name for any casing of a level name/id, else null. */
export function normalizeLevel(value: unknown): string | null {
    if (typeof value !== 'string') return null;
    const v = value.trim().toLowerCase();
    return LEVEL_NAMES.find(name => name.toLowerCase() === v) ?? null;
}

/**
 * SQL for a student's level from a points expression, e.g.
 * levelFromPointsSql('COALESCE(p.points, 0)'). Lists and stats use this so they
 * always agree with resolveLevel(); student_profiles.level is never updated.
 */
export function levelFromPointsSql(points: string): string {
    const steps = [...SAMAM_LEVELS].reverse().filter(l => l.creditsRequired > 0)
        .map(l => `WHEN ${points} >= ${l.creditsRequired} THEN '${l.name}'`);
    return `(CASE ${steps.join(' ')} ELSE '${SAMAM_LEVELS[0].name}' END)`;
}

/** Joinable per-student totals: `LEFT JOIN ${POINTS_PER_STUDENT} p ON p.username = s.username`. */
export const POINTS_PER_STUDENT = '(SELECT username, SUM(credits) AS points FROM sdc_transactions GROUP BY username)';

export interface ResolvedLevel {
    level: string;
    nextLevel: string | null;
    /** Points needed to reach the next level; null once at the top. */
    nextLevelAt: number | null;
    /** 0-100, progress from the current level's floor to the next one. */
    levelProgress: number;
}

export function resolveLevel(points: number): ResolvedLevel {
    const total = Number.isFinite(points) && points > 0 ? points : 0;

    // Highest level whose threshold the student has met.
    let idx = 0;
    for (let i = SAMAM_LEVELS.length - 1; i >= 0; i--) {
        if (total >= SAMAM_LEVELS[i].creditsRequired) { idx = i; break; }
    }

    const current = SAMAM_LEVELS[idx];
    const next = SAMAM_LEVELS[idx + 1] ?? null;

    if (!next) {
        return { level: current.name, nextLevel: null, nextLevelAt: null, levelProgress: 100 };
    }

    const span = next.creditsRequired - current.creditsRequired;
    const gained = total - current.creditsRequired;
    const levelProgress = span > 0
        ? Math.max(0, Math.min(100, Math.round((gained / span) * 100)))
        : 0;

    return {
        level: current.name,
        nextLevel: next.name,
        nextLevelAt: next.creditsRequired,
        levelProgress,
    };
}
