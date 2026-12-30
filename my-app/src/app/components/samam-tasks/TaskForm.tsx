"use client";
import { useState } from "react";
import { FiLock } from "react-icons/fi";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import type { Level, StaffTask } from "./TasksManager";

interface TaskFormProps {
  club: { id: string; name: string };
  levels: Level[];
  counts: Record<string, number>;
  /** The task being edited, or just a level when adding. */
  task: StaffTask | null;
  level: string;
  onClose: () => void;
  onSaved: () => void;
}

/** Add or edit one task. Points are shown, never typed: they come from the level. */
export default function TaskForm({ club, levels, counts, task, level, onClose, onSaved }: TaskFormProps) {
  const [form, setForm] = useState({
    level: task?.level ?? level, title: task?.title ?? "", description: task?.description ?? "",
    opens_at: task?.opens_at ?? "", due_at: task?.due_at ?? "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const edit = (patch: Partial<typeof form>) => {
    setForm(f => ({ ...f, ...patch }));
    setErrors({});
  };
  const chosen = levels.find(l => l.name === form.level);
  const isFull = (l: Level) => l.maxTasks !== null && (counts[l.name] ?? 0) >= l.maxTasks && l.name !== task?.level;
  const levelFixed = !!task && task.submissions > 0;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return setErrors({ title: "Enter a title." });
    setSaving(true);
    try {
      const res = await fetch(task ? `/api/samam-tasks/${task.id}` : "/api/samam-tasks", {
        method: task ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, club_id: club.id }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        toast.success(task ? "Task saved" : "Task added");
        onSaved();
      } else if (data.field && data.field !== "club_id") setErrors({ [data.field]: data.error });
      else toast.error(data.error || "Couldn't save the task");
    } catch {
      toast.error("Couldn't save the task. Check your connection.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
      <DialogContent className="max-w-xl">
        <DialogTitle>{task ? "Edit task" : "New SAMAM task"}</DialogTitle>
        <DialogDescription>For {club.name}</DialogDescription>
        <form onSubmit={save} className="space-y-5" noValidate>
          <FormField
            name="level" label="Level" required error={errors.level}
            hint={levelFixed ? "Students have already submitted this task, so its level can't change."
              : chosen && !chosen.open ? "This level is locked. The task is saved, and students see it once the level opens."
              : chosen ? `Worth ${chosen.points} points once approved.` : undefined}
          >
            {c => (
              <NativeSelect {...c} value={form.level} onChange={e => edit({ level: e.target.value })} disabled={levelFixed}>
                {levels.map(l => (
                  <option key={l.name} value={l.name} disabled={isFull(l)}>
                    {l.name}{l.open ? ` (${l.points} points)` : " (locked)"}{isFull(l) ? `, full: ${l.maxTasks} tasks` : ""}
                  </option>
                ))}
              </NativeSelect>
            )}
          </FormField>
          <FormField name="title" label="Title" required error={errors.title}>
            {c => <Input {...c} value={form.title} maxLength={200} onChange={e => edit({ title: e.target.value })} placeholder="e.g. Build and share a personal web page" />}
          </FormField>
          <FormField name="description" label="What students should do" error={errors.description} hint="Say what file they should hand in.">
            {c => <Textarea {...c} rows={4} value={form.description} onChange={e => edit({ description: e.target.value })} />}
          </FormField>
          <div className="grid gap-5 sm:grid-cols-2">
            <FormField name="opens_at" label="Opens" error={errors.opens_at} hint="Leave empty to open now.">
              {c => <Input {...c} type="datetime-local" value={form.opens_at} onChange={e => edit({ opens_at: e.target.value })} />}
            </FormField>
            <FormField name="due_at" label="Deadline" error={errors.due_at} hint="Leave empty for no deadline.">
              {c => <Input {...c} type="datetime-local" value={form.due_at} onChange={e => edit({ due_at: e.target.value })} />}
            </FormField>
          </div>
          <div className="flex items-center justify-end gap-2">
            {chosen && !chosen.open && <span className="mr-auto flex items-center gap-1.5 text-xs text-gray-500"><FiLock size={12} aria-hidden /> Hidden from students for now</span>}
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={saving}>{saving ? "Saving…" : task ? "Save changes" : "Add task"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
