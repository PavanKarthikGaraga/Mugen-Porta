"use client";
import { useCallback, useEffect, useState } from "react";
import { FiEdit2, FiLock, FiPlus, FiTrash2 } from "react-icons/fi";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { LEVEL_STYLES } from "@/components/ui/level-badge";
import { NativeSelect } from "@/components/ui/native-select";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import TaskForm from "./TaskForm";
import TaskReviews from "./TaskReviews";
import { formatTaskTime } from "./taskTime";

export interface Level { name: string; open: boolean; points: number | null; maxTasks: number | null }
export interface StaffTask {
  id: number; club_id: string; level: string; title: string; description: string | null;
  opens_at: string | null; due_at: string | null; source_activity_code: string | null;
  submissions: number; pending: number; approved: number;
}
interface Club { id: string; name: string; domain: string; taskCount: number; pendingCount: number }

const iconButton = "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-gray-500 transition-colors";

/** SAMAM Tasks for club leads (their clubs) and admins (any club). */
export default function TasksManager() {
  const [clubs, setClubs] = useState<Club[] | null>(null);
  const [clubId, setClubId] = useState("");
  const [levels, setLevels] = useState<Level[]>([]);
  const [tasks, setTasks] = useState<StaffTask[] | null>(null);
  const [error, setError] = useState("");
  const [view, setView] = useState<"tasks" | "review">("tasks");
  const [editing, setEditing] = useState<{ task: StaffTask | null; level: string } | null>(null);

  const load = useCallback(async (club: string) => {
    setError("");
    try {
      const res = await fetch(`/api/samam-tasks${club ? `?club=${encodeURIComponent(club)}` : ""}`);
      const data = await res.json();
      if (!res.ok) return setError(data.error || "Couldn't load the tasks.");
      setClubs(data.clubs);
      setLevels(data.levels);
      if (club) setTasks(data.tasks);
      // First visit: open the club that needs attention, else the first one.
      else setClubId((data.clubs.find((c: Club) => c.pendingCount) ?? data.clubs.find((c: Club) => c.taskCount) ?? data.clubs[0])?.id ?? "");
    } catch {
      setError("Couldn't load the tasks. Check your connection.");
    }
  }, []);

  useEffect(() => { load(clubId); }, [load, clubId]);

  const remove = async (task: StaffTask) => {
    const kept = task.submissions ? `\n\n${task.submissions} submission${task.submissions === 1 ? "" : "s"} and any points already earned are kept.` : "";
    if (!confirm(`Remove "${task.title}"? Students will no longer see it.${kept}`)) return;
    const res = await fetch(`/api/samam-tasks/${task.id}`, { method: "DELETE" }).catch(() => null);
    if (res?.ok) toast.success("Task removed"); else toast.error("Couldn't remove the task");
    load(clubId);
  };

  if (error) {
    return <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error} <button type="button" className="font-semibold underline" onClick={() => load(clubId)}>Try again</button></div>;
  }
  if (clubs && clubs.length === 0) {
    return <p className="rounded-xl border border-dashed border-gray-200 p-10 text-center text-sm text-gray-500">No club is assigned to you yet. Ask an admin to assign one.</p>;
  }
  if (!clubs || !tasks) return <div className="space-y-4"><Skeleton className="h-10 w-72" /><Skeleton className="h-56 w-full rounded-xl" /></div>;

  const club = clubs.find(c => c.id === clubId)!;
  const counts: Record<string, number> = {};
  for (const t of tasks) counts[t.level] = (counts[t.level] ?? 0) + 1;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        {clubs.length > 1 ? (
          <div className="w-full sm:w-80">
            <NativeSelect aria-label="Club" value={clubId} onChange={e => { setTasks(null); setClubId(e.target.value); }}>
              {clubs.map(c => <option key={c.id} value={c.id}>{c.name} · {c.taskCount} task{c.taskCount === 1 ? "" : "s"}{c.pendingCount ? `, ${c.pendingCount} to review` : ""}</option>)}
            </NativeSelect>
          </div>
        ) : <p className="text-base font-bold text-gray-900">{club.name}</p>}
        <div className="flex rounded-lg border border-gray-200 p-0.5" role="group" aria-label="View">
          {(["tasks", "review"] as const).map(v => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}
              className={cn("rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors", view === v ? "bg-brand-soft text-red-800" : "text-gray-600 hover:text-gray-900")}>
              {v === "tasks" ? "Tasks" : `Review${club.pendingCount ? ` (${club.pendingCount})` : ""}`}
            </button>
          ))}
        </div>
        {view === "tasks" && <Button className="ml-auto" onClick={() => setEditing({ task: null, level: levels.find(l => l.open && (counts[l.name] ?? 0) < (l.maxTasks ?? Infinity))?.name ?? levels[0].name })}><FiPlus /> New task</Button>}
      </div>

      {view === "review" ? <TaskReviews clubId={clubId} onReviewed={() => load(clubId)} /> : levels.map(level => {
        const own = tasks.filter(t => t.level === level.name);
        const full = level.maxTasks !== null && own.length >= level.maxTasks;
        return (
          <section key={level.name} aria-labelledby={`level-${level.name}`} className="rounded-xl border border-gray-200">
            <header className={cn("flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3", own.length > 0 && "border-b border-gray-100")}>
              <span aria-hidden className={cn("h-2.5 w-2.5 rounded-full", LEVEL_STYLES[level.name]?.dot)} />
              <h2 id={`level-${level.name}`} className="text-base font-bold text-gray-900">{level.name}</h2>
              {level.open ? (
                <span className="text-sm text-gray-500">{own.length} of {level.maxTasks} tasks · {level.points} points each</span>
              ) : (
                <span className="flex items-center gap-1.5 text-sm text-gray-500"><FiLock size={13} aria-hidden /> Locked for students{own.length ? ` · ${own.length} saved` : ""}</span>
              )}
              <Button size="sm" variant="ghost" className="ml-auto" disabled={full} onClick={() => setEditing({ task: null, level: level.name })}>{full ? "Limit reached" : <><FiPlus /> Add</>}</Button>
            </header>
            {own.length > 0 && (
              <ul className="divide-y divide-gray-100">
                {own.map(t => (
                  <li key={t.id} className="flex items-start gap-3 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-gray-900">{t.title}</p>
                      {t.description && <p className="mt-0.5 line-clamp-2 whitespace-pre-line text-sm text-gray-600">{t.description}</p>}
                      <p className="mt-1 text-xs text-gray-500">
                        {[
                          t.opens_at && `Opens ${formatTaskTime(t.opens_at)}`,
                          t.due_at ? `Due ${formatTaskTime(t.due_at)}` : "No deadline",
                          `${t.submissions} submitted, ${t.approved} approved`,
                          t.source_activity_code && `Moved from ${t.source_activity_code}`,
                        ].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                    <button type="button" aria-label={`Edit ${t.title}`} onClick={() => setEditing({ task: t, level: t.level })} className={cn(iconButton, "hover:bg-gray-100 hover:text-gray-900")}><FiEdit2 size={15} /></button>
                    <button type="button" aria-label={`Remove ${t.title}`} onClick={() => remove(t)} className={cn(iconButton, "hover:bg-red-50 hover:text-red-600")}><FiTrash2 size={15} /></button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}

      {editing && (
        <TaskForm club={club} levels={levels} counts={counts} task={editing.task} level={editing.level}
          onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(clubId); }} />
      )}
    </div>
  );
}
