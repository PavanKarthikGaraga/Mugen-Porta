"use client";
import { useCallback, useEffect, useState } from "react";
import { FiExternalLink } from "react-icons/fi";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { LevelBadge } from "@/components/ui/level-badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { formatTaskTime } from "./taskTime";

const STATUSES = [
  { key: "pending", label: "Waiting", empty: "Nothing is waiting for review." },
  { key: "approved", label: "Approved", empty: "Nothing has been approved yet." },
  { key: "rejected", label: "Rejected", empty: "Nothing has been rejected." },
];

/** Work students handed in for a club's tasks. Approving awards the points. */
export default function TaskReviews({ clubId, onReviewed }: { clubId: string; onReviewed: () => void }) {
  const [status, setStatus] = useState("pending");
  const [rows, setRows] = useState<any[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<number | null>(null);
  const [rejecting, setRejecting] = useState<any>(null);
  const [reason, setReason] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const res = await fetch(`/api/samam-tasks/submissions?club=${encodeURIComponent(clubId)}&status=${status}`);
      const data = await res.json();
      if (res.ok) setRows(data.submissions); else setError(data.error || "Couldn't load the submissions.");
    } catch {
      setError("Couldn't load the submissions. Check your connection.");
    }
  }, [clubId, status]);

  useEffect(() => { setRows(null); load(); }, [load]);

  const review = async (sub: any, decision: "approved" | "rejected") => {
    setBusy(sub.id);
    try {
      const res = await fetch(`/api/samam-tasks/submissions/${sub.id}/review`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: decision, reason }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) toast.success(data.message); else toast.error(data.error || "Couldn't save the review");
      setRejecting(null);
      setReason("");
      await load();
      onReviewed();
    } catch {
      toast.error("Couldn't save the review. Check your connection.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex gap-2" role="group" aria-label="Filter submissions">
        {STATUSES.map(s => (
          <button
            key={s.key} type="button" aria-pressed={status === s.key} onClick={() => setStatus(s.key)}
            className={cn("rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors", status === s.key ? "border-brand bg-brand-soft text-red-800" : "border-gray-200 text-gray-600 hover:bg-gray-50")}
          >
            {s.label}
          </button>
        ))}
      </div>

      {error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error} <button type="button" className="font-semibold underline" onClick={load}>Try again</button></div>
      ) : rows === null ? (
        <Skeleton className="h-40 w-full rounded-xl" />
      ) : rows.length === 0 ? (
        <p className="rounded-xl border border-dashed border-gray-200 p-8 text-center text-sm text-gray-500">{STATUSES.find(s => s.key === status)?.empty}</p>
      ) : (
        <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200">
          {rows.map(sub => (
            <li key={sub.id} className="flex flex-wrap items-center gap-x-6 gap-y-3 p-4">
              <div className="min-w-0 flex-1 basis-64">
                <p className="text-sm font-semibold text-gray-900">{sub.name} <span className="font-normal text-gray-500">· {sub.username} · {sub.branch}, {sub.year} year</span></p>
                <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-gray-700"><LevelBadge level={sub.level} /> {sub.title}{sub.removed && <span className="text-xs text-gray-500">(task removed)</span>}</p>
                <p className="mt-1 text-xs text-gray-500">
                  Submitted {formatTaskTime(sub.submitted_at)}
                  {sub.points_awarded ? ` · ${sub.points_awarded} points awarded` : ""}
                </p>
                {sub.reason && <p className="mt-1 text-xs text-red-700">Reason: {sub.reason}</p>}
              </div>
              <a href={sub.file_url} target="_blank" rel="noopener noreferrer" className="flex max-w-56 items-center gap-1.5 text-sm font-medium text-blue-700 hover:underline">
                <FiExternalLink size={14} className="shrink-0" aria-hidden /> <span className="truncate">{sub.file_name || "Open file"}</span>
              </a>
              {sub.status === "pending" && (
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" disabled={busy === sub.id} onClick={() => setRejecting(sub)}>Reject</Button>
                  <Button size="sm" disabled={busy === sub.id} onClick={() => review(sub, "approved")}>{busy === sub.id ? "Saving…" : "Approve"}</Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <Dialog open={!!rejecting} onOpenChange={open => { if (!open) { setRejecting(null); setReason(""); } }}>
        <DialogContent>
          <DialogTitle>Reject this submission?</DialogTitle>
          <DialogDescription>{rejecting?.name} will see your reason and can submit again.</DialogDescription>
          <FormField name="reason" label="Reason" required>
            {c => <Textarea {...c} rows={3} value={reason} onChange={e => setReason(e.target.value)} />}
          </FormField>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => { setRejecting(null); setReason(""); }}>Cancel</Button>
            <Button disabled={!reason.trim() || busy !== null} onClick={() => review(rejecting, "rejected")}>Reject</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
