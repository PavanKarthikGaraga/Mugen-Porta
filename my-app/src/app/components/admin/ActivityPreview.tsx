"use client";
import { FiFileText, FiLink, FiCalendar, FiMapPin, FiClock, FiTarget, FiGlobe } from "react-icons/fi";
import { SDG_MAP, DOMAINS } from "@/app/Data/activities-mock";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { LevelBadge } from "@/components/ui/level-badge";
import { formatActivityDate, formatTimeRange } from "@/lib/formatSchedule";
import type { ActivityForm } from "./activityForm";

/**
 * Mirrors the sections of the student activity page, drawn from the form as it
 * stands (saved or not) so it can be checked before saving.
 */
export default function ActivityPreview({ activity, open, onOpenChange }: { activity: ActivityForm; open: boolean; onOpenChange: (open: boolean) => void }) {
  const dom = DOMAINS[activity.domain] || { name: activity.domain, color: "#111827" };
  const dateStr = formatActivityDate(activity.activity_date);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogTitle className="text-sm text-gray-500">Student preview</DialogTitle>
        <DialogDescription className="sr-only">How this activity will look to students.</DialogDescription>
        <div className="space-y-6">
        {/* Hero */}
        <div>
          <span className="inline-block text-xs font-bold px-2.5 py-1 rounded-full text-white mb-3" style={{ backgroundColor: dom.color }}>
            {activity.domain} · {dom.name}
          </span>
          <h2 className="text-2xl font-bold text-gray-900">{activity.title || "Untitled Activity"}</h2>
          {activity.category && <p className="text-sm text-gray-500 mt-1">{activity.category}</p>}
          {activity.description && <p className="text-sm text-gray-600 mt-3 leading-relaxed">{activity.description}</p>}

          <div className="flex flex-wrap gap-4 mt-4 text-sm text-gray-600">
            {dateStr && <span className="flex items-center gap-1.5"><FiCalendar size={14} style={{ color: dom.color }} /> {dateStr}</span>}
            {(activity.start_time || activity.end_time) && (
              <span className="flex items-center gap-1.5">
                <FiClock size={14} style={{ color: dom.color }} />
                {formatTimeRange(activity.start_time, activity.end_time)}
              </span>
            )}
            {activity.venue && <span className="flex items-center gap-1.5"><FiMapPin size={14} style={{ color: dom.color }} /> {activity.venue}</span>}
          </div>

          <div className="flex flex-wrap gap-3 mt-4">
            <span className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200">
              {activity.sdc_credits || 0} SAMAM Points
            </span>
            <LevelBadge activity={activity} staff className="rounded-lg px-3 py-1.5 text-xs" />
            <span className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-gray-50 text-gray-700 border border-gray-200">
              {Number(activity.max_seats) > 0 ? `${activity.max_seats} seats` : "No seat limit"}
            </span>
            {Number(activity.registration_open) !== 1 && (
              <span className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-red-50 text-red-700 border border-red-200">
                Registration closed
              </span>
            )}
          </div>
        </div>

        {/* Resources */}
        <div className="border-t pt-5">
          <h3 className="text-sm font-bold text-gray-900 mb-3 flex items-center gap-2"><FiFileText size={14} /> Resources</h3>
          {activity.resources.length === 0 ? (
            <p className="text-xs text-gray-500">No resources added yet.</p>
          ) : (
            <div className="space-y-2">
              {activity.resources.map((r: any, i: number) => (
                <div key={r.id ?? i} className="flex items-center gap-2 p-2.5 border border-gray-100 rounded-lg text-sm">
                  {r.type === "pdf" ? <FiFileText size={14} className="text-red-500" /> : <FiLink size={14} className="text-blue-500" />}
                  <span className="font-medium text-gray-800">{r.title || "Untitled resource"}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Tasks */}
        <div className="border-t pt-5">
          <h3 className="text-sm font-bold text-gray-900 mb-3 flex items-center gap-2"><FiTarget size={14} /> Tasks</h3>
          {activity.assignments.length === 0 ? (
            <p className="text-xs text-gray-500">No tasks added yet.</p>
          ) : (
            <div className="space-y-2">
              {activity.assignments.map((a: any, i: number) => (
                <div key={a.id ?? i} className="p-3 border border-gray-100 rounded-lg">
                  <p className="text-sm font-semibold text-gray-800">{a.title || "Untitled task"}</p>
                  {a.description && <p className="text-xs text-gray-500 mt-1">{a.description}</p>}
                  {(a.startDate || a.endDate) && (
                    <p className="text-xs text-gray-400 mt-1.5">
                      {a.startDate && `Opens ${a.startDate} ${a.startTime || ""}`}{a.endDate && ` · Due ${a.endDate} ${a.endTime || ""}`}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Outcomes / Competencies / GA */}
        <div className="border-t pt-5 grid grid-cols-1 md:grid-cols-3 gap-6">
          <div>
            <h4 className="text-xs font-bold text-gray-900 mb-2 uppercase tracking-wide">Learning Outcomes</h4>
            {activity.outcomes.filter(t => t.trim()).length === 0 ? <p className="text-xs text-gray-500">None yet.</p> : (
              <ul className="space-y-1 text-xs text-gray-600 list-disc list-inside">
                {activity.outcomes.filter(t => t.trim()).map((o, i) => <li key={i}>{o}</li>)}
              </ul>
            )}
          </div>
          <div>
            <h4 className="text-xs font-bold text-gray-900 mb-2 uppercase tracking-wide">Competencies</h4>
            {activity.competencies.filter(t => t.trim()).length === 0 ? <p className="text-xs text-gray-500">None yet.</p> : (
              <div className="flex flex-wrap gap-1.5">
                {activity.competencies.filter(t => t.trim()).map((c, i) => (
                  <span key={i} className="text-xs font-medium px-2 py-1 rounded-full bg-gray-100 text-gray-700">{c}</span>
                ))}
              </div>
            )}
          </div>
          <div>
            <h4 className="text-xs font-bold text-gray-900 mb-2 uppercase tracking-wide">Graduate Attributes</h4>
            {activity.ga.filter(t => t.trim()).length === 0 ? <p className="text-xs text-gray-500">None yet.</p> : (
              <div className="flex flex-wrap gap-1.5">
                {activity.ga.filter(t => t.trim()).map((g, i) => (
                  <span key={i} className="text-xs font-medium px-2 py-1 rounded-full bg-purple-50 text-purple-700 border border-purple-100">{g}</span>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* SDGs */}
        {activity.sdgs.length > 0 && (
          <div className="border-t pt-5">
            <h3 className="text-sm font-bold text-gray-900 mb-3 flex items-center gap-2"><FiGlobe size={14} /> Sustainable Development Goals</h3>
            <div className="flex flex-col gap-2">
              {activity.sdgs.map(sdg => (
                <span key={sdg} className="text-sm font-semibold px-4 py-2 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 w-fit">
                  SDG {sdg}: {SDG_MAP[sdg] || "Sustainable Goal"}
                </span>
              ))}
            </div>
          </div>
        )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
