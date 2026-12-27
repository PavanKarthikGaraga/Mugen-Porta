import * as React from "react";
import { FiAlertCircle } from "react-icons/fi";
import { normalizeActivityLevel } from "@/lib/samamLevels";
import { cn } from "@/lib/utils";

/** Colours per SAMAM level, matching the level ladder shown to students. */
export const LEVEL_STYLES: Record<string, { badge: string; dot: string }> = {
  Explorer:     { badge: "text-gray-700 bg-gray-50 border-gray-200",          dot: "bg-gray-500" },
  Foundation:   { badge: "text-emerald-700 bg-emerald-50 border-emerald-200", dot: "bg-emerald-600" },
  Practitioner: { badge: "text-blue-700 bg-blue-50 border-blue-200",          dot: "bg-blue-600" },
  Leader:       { badge: "text-amber-700 bg-amber-50 border-amber-200",       dot: "bg-amber-600" },
  Innovator:    { badge: "text-purple-700 bg-purple-50 border-purple-200",    dot: "bg-purple-600" },
  Fellow:       { badge: "text-pink-700 bg-pink-50 border-pink-200",          dot: "bg-pink-600" },
};

interface LevelBadgeProps {
  /** Row with `samam_level`, and the legacy `difficulty` on older activities. */
  activity: { samam_level?: string | null; difficulty?: string | null };
  /** Staff see that a level still has to be chosen; students just see less. */
  staff?: boolean;
  /** Leaves the old value to the tooltip, for tables. */
  short?: boolean;
  className?: string;
}

/**
 * An activity's level. Older activities may have no level yet: students then
 * see the old value in neutral grey (or nothing), staff see a prompt to set it.
 */
export function LevelBadge({ activity, staff = false, short = false, className }: LevelBadgeProps) {
  const base = "inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold";
  const level = normalizeActivityLevel(activity?.samam_level);
  if (level) return <span className={cn(base, LEVEL_STYLES[level].badge, className)}>{level}</span>;

  const old = activity?.difficulty || null;
  if (staff) {
    return (
      <span
        className={cn(base, "text-amber-700 bg-amber-50 border-amber-200", className)}
        title={old ? `Was "${old}". Edit the activity to choose one of the six levels.` : "Edit the activity to choose one of the six levels."}
      >
        <FiAlertCircle size={11} aria-hidden /> Level not set{old && !short ? ` (was ${old})` : ""}
      </span>
    );
  }
  return old ? <span className={cn(base, "text-gray-500 bg-gray-50 border-gray-200", className)}>{old}</span> : null;
}
