import * as React from "react";
import { normalizeLevel } from "@/lib/samamLevels";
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

/** The SAMAM level a task belongs to. */
export function LevelBadge({ level, className }: { level: string; className?: string }) {
  const name = normalizeLevel(level);
  if (!name) return null;
  return (
    <span className={cn("inline-flex items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold", LEVEL_STYLES[name].badge, className)}>
      {name}
    </span>
  );
}
