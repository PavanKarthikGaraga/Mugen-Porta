"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { FiCheckCircle, FiClock, FiLock, FiUpload, FiXCircle } from "react-icons/fi";
import { toast } from "sonner";
import { formatTaskTime, taskWindow } from "@/app/components/samam-tasks/taskTime";
import { Button } from "@/components/ui/button";
import { LEVEL_STYLES } from "@/components/ui/level-badge";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

interface Task {
  id: number; title: string; description: string | null; points: number; opens_at: string | null; due_at: string | null;
  submission: { status: "pending" | "approved" | "rejected"; reason: string | null; file_url: string; file_name: string | null; points_awarded: number | null } | null;
}
interface TasksPage {
  now: string; clubName: string | null; points: number; level: string; nextLevel: string | null; nextLevelAt: number | null;
  levels: { name: string; points: number | null; state: "current" | "passed" | "locked" }[];
  tasks: Task[];
}

const MAX_UPLOAD_MB = 8;

const STATUS = {
  pending:  { label: "Waiting for review", Icon: FiClock,       cls: "text-amber-700" },
  approved: { label: "Approved",           Icon: FiCheckCircle, cls: "text-emerald-700" },
  rejected: { label: "Rejected",           Icon: FiXCircle,     cls: "text-red-700" },
};

export default function SamamTasksPage() {
  const [data, setData] = useState<TasksPage | null>(null);
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState<number | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const target = useRef<number | null>(null);

  const load = useCallback(async () => {
    setError("");
    try {
      const res = await fetch("/api/samam-tasks");
      const body = await res.json();
      if (res.ok) setData(body); else setError(body.error || "Couldn't load your tasks.");
    } catch {
      setError("Couldn't load your tasks. Check your connection.");
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const submit = async (taskId: number, file: File) => {
    if (file.size > MAX_UPLOAD_MB * 1024 * 1024) return toast.error(`This file is too large. The limit is ${MAX_UPLOAD_MB} MB.`);
    setUploading(taskId);
    try {
      const form = new FormData();
      form.append("file", file);
      const upload = await fetch("/api/upload", { method: "POST", body: form });
      const uploaded = await upload.json().catch(() => ({}));
      if (!upload.ok || !uploaded.url) return toast.error(uploaded.error || "The upload failed. Try again.");
      const res = await fetch(`/api/samam-tasks/${taskId}/submit`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fileUrl: uploaded.url, fileName: file.name }),
      });
      const body = await res.json().catch(() => ({}));
      if (res.ok) toast.success("Submitted. Your club lead will review it."); else toast.error(body.error || "Couldn't submit the task");
      load();
    } catch {
      toast.error("Couldn't submit the task. Check your connection.");
    } finally {
      setUploading(null);
    }
  };

  if (error) {
    return <div className="mx-auto max-w-4xl rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">{error} <button type="button" className="font-semibold underline" onClick={load}>Try again</button></div>;
  }
  if (!data) return <div className="mx-auto max-w-4xl space-y-4"><Skeleton className="h-24 w-full rounded-xl" /><Skeleton className="h-64 w-full rounded-xl" /></div>;

  const isOpen = data.levels.some(l => l.state === "current");

  return (
    <div className="mx-auto max-w-4xl space-y-5 pb-10">
      <input
        ref={fileInput} type="file" className="hidden" tabIndex={-1} aria-hidden
        onChange={e => {
          const file = e.target.files?.[0];
          if (file && target.current !== null) submit(target.current, file);
          e.target.value = "";
        }}
      />

      <header className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm">
        <h1 className="text-xl font-bold text-gray-900">SAMAM Tasks</h1>
        <p className="mt-1 text-sm text-gray-600">
          You are at <strong className="text-gray-900">{data.level}</strong> with <strong className="text-gray-900">{data.points} points</strong>.
          {data.nextLevel && data.nextLevelAt !== null && ` ${data.nextLevelAt - data.points} more to reach ${data.nextLevel}.`}
        </p>
        {data.clubName && <p className="mt-0.5 text-sm text-gray-500">Tasks from {data.clubName}</p>}
      </header>

      {!isOpen && (
        <p className="rounded-xl border border-gray-200 bg-white p-6 text-sm text-gray-600 shadow-sm">{data.level} tasks are not open yet. You will see them here when they are.</p>
      )}

      {data.levels.map(level => level.state !== "current" ? (
        <div key={level.name} className="flex items-center gap-3 rounded-xl border border-gray-200 bg-gray-50 px-5 py-4 text-gray-500">
          {level.state === "passed" ? <FiCheckCircle size={16} aria-hidden /> : <FiLock size={16} aria-hidden />}
          <span className="text-sm font-semibold">{level.name}</span>
          <span className="ml-auto text-sm">{level.state === "passed" ? "Level passed" : "Locked"}</span>
        </div>
      ) : (
        <section key={level.name} aria-labelledby="current-level" className="rounded-xl border border-gray-200 bg-white shadow-sm">
          <header className="flex flex-wrap items-center gap-x-3 border-b border-gray-100 px-5 py-4">
            <span aria-hidden className={cn("h-2.5 w-2.5 rounded-full", LEVEL_STYLES[level.name]?.dot)} />
            <h2 id="current-level" className="text-base font-bold text-gray-900">{level.name}</h2>
            <span className="text-sm text-gray-500">{level.points} points each</span>
            <span className="ml-auto text-sm text-gray-500">{data.tasks.filter(t => t.submission?.status === "approved").length} of {data.tasks.length} approved</span>
          </header>
          {data.tasks.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-gray-500">
              {data.clubName ? `${data.clubName} hasn't added ${level.name} tasks yet.` : <>Join a club to get tasks. See <Link className="font-semibold text-red-800 underline" href="/dashboard/student/club">My Club</Link>.</>}
            </p>
          ) : (
            <ul className="divide-y divide-gray-100">
              {data.tasks.map(task => {
                const window = taskWindow(task, data.now);
                const sub = task.submission;
                const status = sub && STATUS[sub.status];
                const canSubmit = window === "open" && (!sub || sub.status === "rejected");
                return (
                  <li key={task.id} className="flex flex-wrap items-start gap-x-6 gap-y-3 px-5 py-4">
                    <div className="min-w-0 flex-1 basis-64">
                      <h3 className="text-sm font-semibold text-gray-900">{task.title}</h3>
                      {task.description && <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-gray-600">{task.description}</p>}
                      <p className="mt-1.5 text-xs text-gray-500">
                        {[task.opens_at && window === "early" && `Opens ${formatTaskTime(task.opens_at)}`, task.due_at ? `Due ${formatTaskTime(task.due_at)}` : "No deadline"].filter(Boolean).join(" · ")}
                      </p>
                      {sub?.status === "rejected" && sub.reason && <p className="mt-1.5 text-sm text-red-700">Reason: {sub.reason}</p>}
                    </div>
                    <div className="flex flex-col items-start gap-2 sm:items-end">
                      {status && (
                        <span className={cn("flex items-center gap-1.5 text-sm font-semibold", status.cls)}>
                          <status.Icon size={15} aria-hidden /> {status.label}{sub.points_awarded ? `, +${sub.points_awarded}` : ""}
                        </span>
                      )}
                      {sub && <a href={sub.file_url} target="_blank" rel="noopener noreferrer" className="max-w-48 truncate text-xs text-blue-700 hover:underline">{sub.file_name || "Your file"}</a>}
                      {canSubmit ? (
                        <Button size="sm" disabled={uploading !== null} onClick={() => { target.current = task.id; fileInput.current?.click(); }}>
                          <FiUpload /> {uploading === task.id ? "Uploading…" : sub ? "Submit again" : "Submit file"}
                        </Button>
                      ) : (!sub || sub.status === "rejected") && (
                        <span className="flex items-center gap-1.5 text-sm text-gray-500"><FiLock size={13} aria-hidden /> {window === "early" ? "Not open yet" : "Closed"}</span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}
