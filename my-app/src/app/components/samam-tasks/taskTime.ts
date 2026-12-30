/** Task times are Indian wall-clock text, "YYYY-MM-DDTHH:MM". Never turned into a local Date. */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function formatTaskTime(value: string | null | undefined): string | null {
  const m = String(value ?? "").match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/);
  if (!m) return null;
  const hour = Number(m[4]);
  return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}, ${hour % 12 || 12}:${m[5]} ${hour >= 12 ? "PM" : "AM"}`;
}

/** Where `now` (same text format, any separator) falls in a task's window. */
export function taskWindow(task: { opens_at: string | null; due_at: string | null }, now: string): "early" | "open" | "closed" {
  const at = now.replace(" ", "T").slice(0, 16);
  if (task.opens_at && at < task.opens_at) return "early";
  if (task.due_at && at > task.due_at) return "closed";
  return "open";
}
