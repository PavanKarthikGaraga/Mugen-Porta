/**
 * Formatting helpers for an activity's schedule (activity_date / start_time /
 * end_time), shared by the student catalogue and My Activities so both render
 * the same way.
 *
 * MySQL hands these back as an ISO timestamp for DATE and "HH:MM:SS" for TIME,
 * and any of them may be NULL on activities created before scheduling existed.
 */

/**
 * YYYY-MM-DD for a DATE column value, or "" if there isn't one.
 *
 * mysql2 turns a DATE into midnight in the server's own timezone, so on a
 * server running in IST "14 Aug" reaches the browser as
 * "2026-08-13T18:30:00.000Z". Cutting the first ten characters off that gave
 * the day before, and saving the form then wrote the wrong day back. Reading
 * it in India time is right for a server in either UTC or IST.
 */
export function toISTDateString(value: any): string {
    if (!value) return '';
    if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
    const d = new Date(value);
    if (isNaN(d.getTime())) return '';
    return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
    }).format(d);
}

export function formatActivityDate(value: any): string | null {
    const raw = toISTDateString(value);
    if (!raw) return null;
    const d = new Date(`${raw}T00:00:00`);
    if (isNaN(d.getTime())) return null;
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

// "14:30:00" -> "2:30 PM"
function formatTime(value: any): string | null {
    if (!value) return null;
    const [h, m] = String(value).split(':');
    const hour = Number(h);
    if (!Number.isFinite(hour)) return null;
    const suffix = hour >= 12 ? 'PM' : 'AM';
    const hour12 = hour % 12 === 0 ? 12 : hour % 12;
    return `${hour12}:${m ?? '00'} ${suffix}`;
}

export function formatTimeRange(start: any, end: any): string | null {
    const s = formatTime(start);
    const e = formatTime(end);
    if (s && e) return `${s} – ${e}`;
    return s || e || null;
}
