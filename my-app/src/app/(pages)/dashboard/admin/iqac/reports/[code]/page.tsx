"use client";
import { useState, useEffect, use, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  FiArrowLeft, FiUpload, FiX, FiSave, FiDownload, FiPlus, FiImage, FiFileText,
} from "react-icons/fi";
import { generateIqacActivityReportPdf } from "@/lib/activityReportPdf";
import { SDG_MAP } from "@/app/Data/activities-mock";

const BRAND = "rgb(151,0,3)";
const MAX_GALLERY = 4;
const MAX_ATTENDANCE_SHEETS = 10;

type GalleryItem = { url: string };

function currentAcademicYear() {
  const now = new Date();
  const y = now.getMonth() >= 5 ? now.getFullYear() : now.getFullYear() - 1; // AY starts ~June
  return `${y}-${String((y + 1) % 100).padStart(2, "0")}`;
}

function formatActivityDate(dateStr?: string) {
  if (!dateStr) return "";
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return "";
  const months = ["January","February","March","April","May","June","July","August","September","October","November","December"];
  return `${String(d.getDate()).padStart(2, "0")}/${months[d.getMonth()]}/${d.getFullYear()}`;
}

function UploadSlot({
  label, url, onUpload, onRemove, uploading, aspect, hint,
}: {
  label: string; url: string; onUpload: (file: File) => void; onRemove?: () => void;
  uploading: boolean; aspect?: string; hint?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const dragCounter = useRef(0);

  const handleFiles = (files: FileList | null) => {
    const file = files?.[0];
    if (file && file.type.startsWith("image/")) onUpload(file);
  };

  return (
    <div>
      <p className="text-xs font-semibold text-gray-700 mb-1.5">{label}</p>
      {hint && <p className="text-[11px] text-gray-400 mb-2">{hint}</p>}
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          handleFiles(e.target.files);
          e.target.value = "";
        }}
      />
      {url ? (
        <div className="relative inline-block">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt={label} className={`rounded-lg border border-gray-200 object-cover ${aspect || "max-h-48"}`} />
          <button aria-label="Close"
            type="button"
            onClick={onRemove}
            className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-white border border-gray-200 shadow-sm flex items-center justify-center text-gray-500 hover:text-red-600"
          >
            <FiX size={13} />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={uploading}
          onDragEnter={(e) => {
            e.preventDefault();
            dragCounter.current++;
            setIsDragging(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            dragCounter.current--;
            if (dragCounter.current <= 0) setIsDragging(false);
          }}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            dragCounter.current = 0;
            setIsDragging(false);
            handleFiles(e.dataTransfer.files);
          }}
          className={`w-full sm:w-64 h-40 border-2 border-dashed rounded-lg flex flex-col items-center justify-center gap-2 transition-colors disabled:opacity-50 ${
            isDragging
              ? "border-gray-400 bg-gray-50 text-gray-600"
              : "border-gray-200 text-gray-400 hover:border-gray-300 hover:text-gray-500"
          }`}
        >
          <FiUpload size={20} />
          <span className="text-xs font-medium">
            {uploading ? "Uploading…" : isDragging ? "Drop to upload" : "Click or drag & drop to upload"}
          </span>
        </button>
      )}
    </div>
  );
}

function BulletListInput({ value, onChange, placeholder }: { value: string; onChange: (value: string) => void; placeholder?: string }) {
  const items = value ? value.split("\n") : [""];
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  const setItems = (next: string[]) => onChange(next.join("\n"));

  return (
    <div className="space-y-1">
      {items.map((item, idx) => (
        <div key={idx} className="flex items-center gap-2">
          <span className="text-gray-400 text-sm select-none">•</span>
          <input
            ref={(el) => { inputRefs.current[idx] = el; }}
            value={item}
            placeholder={idx === 0 ? placeholder : ""}
            onChange={(e) => {
              const next = [...items];
              next[idx] = e.target.value;
              setItems(next);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                const next = [...items];
                next.splice(idx + 1, 0, "");
                setItems(next);
                requestAnimationFrame(() => inputRefs.current[idx + 1]?.focus());
              } else if (e.key === "Backspace" && item === "" && items.length > 1) {
                e.preventDefault();
                const next = items.filter((_, i) => i !== idx);
                setItems(next);
                requestAnimationFrame(() => inputRefs.current[Math.max(0, idx - 1)]?.focus());
              }
            }}
            className="flex-1 px-2 py-1.5 text-sm border-b border-gray-200 focus:outline-none focus:border-gray-400"
          />
          {items.length > 1 && (
            <button aria-label="Close"
              type="button"
              onClick={() => setItems(items.filter((_, i) => i !== idx))}
              className="text-gray-300 hover:text-red-500"
            >
              <FiX size={14} />
            </button>
          )}
        </div>
      ))}
      <button
        type="button"
        onClick={() => { setItems([...items, ""]); requestAnimationFrame(() => inputRefs.current[items.length]?.focus()); }}
        className="flex items-center gap-1 text-xs font-medium text-gray-500 hover:text-gray-700 mt-1"
      >
        <FiPlus size={12} /> Add bullet
      </button>
    </div>
  );
}

export default function IqacActivityReportFormPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = use(params);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);

  const [activity, setActivity] = useState<any>(null);
  const [reportStatus, setReportStatus] = useState<string | null>(null);
  const [showAttendanceSlot, setShowAttendanceSlot] = useState(true);

  const [form, setForm] = useState({
    organizingEntity: "SAC (Student Activity Center)",
    directorName: "Er. P Sai Vijay",
    directorTitle: "Director-SAC",
    facultyName: "",
    facultyId: "",
    facultyTitle: "Faculty Mentor",
    studentLeadName: "",
    academicYear: currentAcademicYear(), timeSlot: "", venue: "", studentsParticipated: "",
    posterUrl: "", permissionLetterUrl: "",
    overview: "", objectives: "", proceedings: "", keyHighlights: "", learningOutcomes: "", conclusion: "",
    gallery: [] as GalleryItem[],
    attendanceSheets: [] as string[],
  });

  useEffect(() => {
    Promise.all([
      fetch(`/api/dashboard/iqac/activities/${code}`),
      fetch(`/api/dashboard/iqac/reports/${code}`)
    ]).then(async ([actRes, repRes]) => {
      const actData = await actRes.json();
      const repData = await repRes.json();
      if (!actRes.ok) {
        toast.error("Failed to load activity");
        return;
      }
      setActivity(actData.activity);
      
      const timeSlot = actData.activity.start_time && actData.activity.end_time
          ? `${String(actData.activity.start_time).slice(0, 5)} to ${String(actData.activity.end_time).slice(0, 5)}`
          : "";

      if (repData.report && repData.report.id) {
        setReportStatus(repData.report.status);
        setForm({
          organizingEntity: repData.report.organizing_entity || "SAC (Student Activity Center)",
          directorName: repData.report.director_name || "Er. P Sai Vijay",
          directorTitle: repData.report.director_title || "Director-SAC",
          facultyName: repData.report.faculty_name || "",
          facultyId: repData.report.faculty_id || "",
          facultyTitle: repData.report.faculty_title || "Faculty Mentor",
          studentLeadName: repData.report.student_lead_name || "",
          academicYear: repData.report.academic_year || currentAcademicYear(),
          timeSlot: repData.report.time_slot || timeSlot,
          venue: repData.report.venue || actData.activity.venue || "",
          studentsParticipated: repData.report.students_participated ?? "",
          posterUrl: repData.report.poster_url || "",
          permissionLetterUrl: repData.report.permission_letter_url || "",
          overview: repData.report.overview || "",
          objectives: repData.report.objectives || "",
          proceedings: repData.report.proceedings || "",
          keyHighlights: repData.report.key_highlights || "",
          learningOutcomes: repData.report.learning_outcomes || "",
          conclusion: repData.report.conclusion || "",
          gallery: repData.report.gallery || [],
          attendanceSheets: repData.report.attendance_sheets || [],
        });
        if ((repData.report.attendance_sheets || []).length > 0) setShowAttendanceSlot(false);
      } else {
        setForm((prev) => ({
          ...prev,
          timeSlot,
          venue: actData.activity.venue || "",
        }));
      }
    }).catch(() => toast.error("Failed to load data")).finally(() => setLoading(false));
  }, [code]);

  const uploadFile = async (file: File, key: string): Promise<string | null> => {
    if (file.size > 50 * 1024 * 1024) { toast.error("File too large (max 50 MB)"); return null; }
    setUploadingKey(key);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok || !data.url) { toast.error(data.error || "Upload failed"); return null; }
      return data.url;
    } catch {
      toast.error("Upload error");
      return null;
    } finally {
      setUploadingKey(null);
    }
  };

  const buildPayload = (markGenerated: boolean, reportPdfUrl?: string) => ({
    organizing_entity: form.organizingEntity,
    director_name: form.directorName,
    director_title: form.directorTitle,
    faculty_name: form.facultyName,
    faculty_id: form.facultyId,
    faculty_title: form.facultyTitle,
    student_lead_name: form.studentLeadName,
    academic_year: form.academicYear,
    time_slot: form.timeSlot,
    venue: form.venue,
    students_participated: form.studentsParticipated === "" ? null : Number(form.studentsParticipated),
    poster_url: form.posterUrl,
    permission_letter_url: form.permissionLetterUrl,
    overview: form.overview,
    objectives: form.objectives,
    proceedings: form.proceedings,
    key_highlights: form.keyHighlights,
    learning_outcomes: form.learningOutcomes,
    conclusion: form.conclusion,
    gallery: form.gallery,
    attendance_sheets: form.attendanceSheets,
    status: markGenerated ? 'generated' : 'draft',
    report_pdf_url: reportPdfUrl,
  });

  const saveDraft = async (markGenerated = false, reportPdfUrl?: string) => {
    const res = await fetch(`/api/dashboard/iqac/reports/${code}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(buildPayload(markGenerated, reportPdfUrl)),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || data.message || "Failed to save");
    return data;
  };

  const handleSaveDraft = async () => {
    setSaving(true);
    try {
      await saveDraft(false);
      toast.success("Draft saved");
    } catch (err: any) {
      toast.error(err.message || "Failed to save draft");
    } finally {
      setSaving(false);
    }
  };

  const handleGenerate = async () => {
    if (!form.posterUrl) { toast.error("Upload the activity poster first"); return; }
    if (!form.permissionLetterUrl) { toast.error("Upload the permission letter first"); return; }
    if (form.gallery.length !== 4) { toast.error("Upload exactly 4 gallery photos"); return; }
    if (form.attendanceSheets.length === 0) { toast.error("Upload at least one attendance sheet scan"); return; }
    if (!form.facultyName.trim()) { toast.error("Faculty name is required"); return; }
    if (!form.overview.trim()) { toast.error("Activity Overview is required"); return; }
    if (!form.proceedings.trim()) { toast.error("Activity Proceedings are required"); return; }
    if (!form.conclusion.trim()) { toast.error("Conclusion is required"); return; }

    const checkBullets = (text: string, name: string) => {
      const count = text.split("\n").map(s => s.trim()).filter(Boolean).length;
      if (count !== 5) {
        toast.error(`${name} must have exactly 5 bullet points (you have ${count}).`);
        return false;
      }
      return true;
    };

    if (!checkBullets(form.objectives, "Objectives")) return;
    if (!checkBullets(form.keyHighlights, "Key Highlights")) return;
    if (!checkBullets(form.learningOutcomes, "Learning Outcomes")) return;

    setGenerating(true);
    try {
      const pdfBlob = await generateIqacActivityReportPdf({
        activityTitle: activity?.title || "",
        activityDate: formatActivityDate(activity?.activity_date),
        organizingEntity: form.organizingEntity,
        directorName: form.directorName,
        directorTitle: form.directorTitle,
        facultyName: form.facultyName,
        facultyTitle: form.facultyTitle,
        posterUrl: form.posterUrl,
        permissionLetterUrl: form.permissionLetterUrl,
        eventParticulars: {
          activityName: activity?.title || "",
          organizingClub: form.organizingEntity,
          academicYear: form.academicYear,
          facultyIncharge: [form.facultyName, form.facultyId].filter(Boolean).join(" - "),
          studentLead: form.studentLeadName || "-",
          timeSlot: form.timeSlot,
          venue: form.venue,
          studentsParticipated: form.studentsParticipated ? String(form.studentsParticipated) : "",
          sdgsMapped: (typeof activity?.sdgs === 'string' ? JSON.parse(activity.sdgs || '[]') : (activity?.sdgs || [])).map((num: number) => `SDG ${num}: ${SDG_MAP[num]}`).join(", "),
        },
        overview: form.overview,
        objectives: form.objectives,
        proceedings: form.proceedings,
        keyHighlights: form.keyHighlights,
        learningOutcomes: form.learningOutcomes,
        conclusion: form.conclusion,
        gallery: form.gallery,
        attendanceSheets: form.attendanceSheets,
      });

      let reportPdfUrl: string | undefined = undefined;
      if (pdfBlob) {
        const file = new File([pdfBlob], `report-${code}-${Date.now()}.pdf`, { type: "application/pdf" });
        const url = await uploadFile(file, "report-pdf");
        if (!url) {
           throw new Error("Failed to upload the generated PDF report. Please try again.");
        }
        reportPdfUrl = url;
      }

      await saveDraft(true, reportPdfUrl);
      setReportStatus("generated");
      toast.success("Report generated and updated successfully");
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || "Failed to generate report");
    } finally {
      setGenerating(false);
    }
  };

  if (loading) return <div className="p-12 text-center text-gray-500">Loading activity...</div>;
  if (!activity) return <div className="p-12 text-center text-gray-500">Activity not found.</div>;

  return (
    <div
      className="max-w-4xl mx-auto space-y-5 pb-24"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => e.preventDefault()}
    >
      <div className="flex items-center gap-4">
        <Link aria-label="Back" href="/dashboard/admin/iqac/reports" className="p-2 bg-gray-100 rounded-full hover:bg-gray-200">
          <FiArrowLeft />
        </Link>
        <div>
          <h1 className="text-xl font-bold text-gray-900">{activity.title}</h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Event Date: {formatActivityDate(activity.activity_date)}
            {reportStatus === "generated" && <span className="ml-2 text-emerald-600 font-medium">&middot; Status: Generated</span>}
          </p>
        </div>
      </div>

      <section className="bg-white rounded-xl border border-gray-100 shadow-sm p-6 space-y-4">
        <h2 className="text-sm font-bold text-gray-900">Custom Signatures & Entity</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Organizing Entity</label>
            <input
              value={form.organizingEntity}
              onChange={(e) => setForm({ ...form, organizingEntity: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-gray-200 rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Director Name</label>
            <input
              value={form.directorName}
              onChange={(e) => setForm({ ...form, directorName: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-gray-200 rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Director Title</label>
            <input
              value={form.directorTitle}
              onChange={(e) => setForm({ ...form, directorTitle: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-gray-200 rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Student Lead Name</label>
            <input
              value={form.studentLeadName}
              onChange={(e) => setForm({ ...form, studentLeadName: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-gray-200 rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Faculty Name</label>
            <input
              value={form.facultyName}
              onChange={(e) => setForm({ ...form, facultyName: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-gray-200 rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Faculty ID</label>
            <input
              value={form.facultyId}
              onChange={(e) => setForm({ ...form, facultyId: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-gray-200 rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Faculty Title</label>
            <input
              value={form.facultyTitle}
              onChange={(e) => setForm({ ...form, facultyTitle: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-gray-200 rounded-md"
            />
          </div>
        </div>
      </section>

      <section className="bg-white rounded-xl border border-gray-100 shadow-sm p-6 space-y-4">
        <h2 className="text-sm font-bold text-gray-900">Event Particulars</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Academic Year</label>
            <input
              value={form.academicYear}
              onChange={(e) => setForm({ ...form, academicYear: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-gray-200 rounded-md focus:outline-none focus:border-gray-400"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Time Slot</label>
            <input
              value={form.timeSlot}
              onChange={(e) => setForm({ ...form, timeSlot: e.target.value })}
              placeholder="10:00 AM to 12:00 PM"
              className="w-full px-3 py-2 text-sm border border-gray-200 rounded-md focus:outline-none focus:border-gray-400"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Venue</label>
            <input
              value={form.venue}
              onChange={(e) => setForm({ ...form, venue: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-gray-200 rounded-md focus:outline-none focus:border-gray-400"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Students Participated</label>
            <input
              type="number"
              min={0}
              value={form.studentsParticipated}
              onChange={(e) => setForm({ ...form, studentsParticipated: e.target.value })}
              onWheel={(e) => (e.target as HTMLElement).blur()}
              className="w-full px-3 py-2 text-sm border border-gray-200 rounded-md focus:outline-none focus:border-gray-400"
            />
          </div>
        </div>
      </section>

      <section className="bg-white rounded-xl border border-gray-100 shadow-sm p-6 space-y-5">
        <h2 className="text-sm font-bold text-gray-900">Poster &amp; Permission Letter</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          <UploadSlot
            label="Activity Poster"
            hint="Portrait, 3:4 ratio (e.g. 900x1200px) — should include event name, venue, and date/time."
            url={form.posterUrl}
            uploading={uploadingKey === "poster"}
            aspect="w-64 h-auto aspect-[3/4]"
            onUpload={async (file) => {
              const url = await uploadFile(file, "poster");
              if (url) setForm((p) => ({ ...p, posterUrl: url }));
            }}
            onRemove={() => setForm((p) => ({ ...p, posterUrl: "" }))}
          />
          <UploadSlot
            label="Permission Letter"
            hint="Scanned copy of the signed permission letter. Portrait, A4-like ratio (roughly 1:1.4)."
            url={form.permissionLetterUrl}
            uploading={uploadingKey === "permission"}
            aspect="w-64 h-auto"
            onUpload={async (file) => {
              const url = await uploadFile(file, "permission");
              if (url) setForm((p) => ({ ...p, permissionLetterUrl: url }));
            }}
            onRemove={() => setForm((p) => ({ ...p, permissionLetterUrl: "" }))}
          />
        </div>
      </section>

      <section className="bg-white rounded-xl border border-gray-100 shadow-sm p-6 space-y-5">
        <h2 className="text-sm font-bold text-gray-900">Description</h2>

        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1">1. Activity Overview</label>
          <textarea rows={4} value={form.overview} onChange={(e) => setForm({ ...form, overview: e.target.value })}
            className="w-full px-3 py-2 text-sm border border-gray-200 rounded-md focus:outline-none focus:border-gray-400" />
        </div>

        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1">2. Objectives</label>
          <p className="text-[11px] text-gray-400 mb-1.5">Press Enter for a new bullet point.</p>
          <BulletListInput
            value={form.objectives}
            onChange={(v) => setForm({ ...form, objectives: v })}
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1">3. Activity Proceedings</label>
          <textarea rows={8} value={form.proceedings} onChange={(e) => setForm({ ...form, proceedings: e.target.value })}
            className="w-full px-3 py-2 text-sm border border-gray-200 rounded-md focus:outline-none focus:border-gray-400" />
        </div>

        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1">4. Key Highlights</label>
          <p className="text-[11px] text-gray-400 mb-1.5">Press Enter for a new bullet point.</p>
          <BulletListInput
            value={form.keyHighlights}
            onChange={(v) => setForm({ ...form, keyHighlights: v })}
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1">5. Learning Outcomes</label>
          <p className="text-[11px] text-gray-400 mb-1.5">Press Enter for a new bullet point.</p>
          <BulletListInput
            value={form.learningOutcomes}
            onChange={(v) => setForm({ ...form, learningOutcomes: v })}
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1">6. Conclusion</label>
          <textarea rows={3} value={form.conclusion} onChange={(e) => setForm({ ...form, conclusion: e.target.value })}
            className="w-full px-3 py-2 text-sm border border-gray-200 rounded-md focus:outline-none focus:border-gray-400" />
        </div>
      </section>

      <section className="bg-white rounded-xl border border-gray-100 shadow-sm p-6 space-y-4">
        <h2 className="text-sm font-bold text-gray-900">Activity Gallery</h2>
        <p className="text-[11px] text-gray-400">Exactly {MAX_GALLERY} photos required.</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          {form.gallery.map((item, idx) => (
            <div key={idx} className="relative inline-block">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={item.url} alt={`Gallery ${idx + 1}`} className="w-64 h-48 object-cover rounded-lg border border-gray-200" />
              <button aria-label="Close"
                type="button"
                onClick={() => setForm((p) => ({ ...p, gallery: p.gallery.filter((_, i) => i !== idx) }))}
                className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-white border border-gray-200 shadow-sm flex items-center justify-center text-gray-500 hover:text-red-600"
              >
                <FiX size={13} />
              </button>
            </div>
          ))}
          {form.gallery.length < MAX_GALLERY && (
            <UploadSlot
              label={`Photo ${form.gallery.length + 1}`}
              url=""
              uploading={uploadingKey === "gallery"}
              onUpload={async (file) => {
                const url = await uploadFile(file, "gallery");
                if (url) setForm((p) => ({ ...p, gallery: [...p.gallery, { url }] }));
              }}
            />
          )}
        </div>
      </section>

      <section className="bg-white rounded-xl border border-gray-100 shadow-sm p-6 space-y-4">
        <h2 className="text-sm font-bold text-gray-900">List of Participants</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          {form.attendanceSheets.map((url, idx) => (
            <div key={idx} className="relative inline-block">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt={`Attendance sheet ${idx + 1}`} className="w-64 h-auto rounded-lg border border-gray-200" />
              <button aria-label="Close"
                type="button"
                onClick={() => setForm((p) => ({ ...p, attendanceSheets: p.attendanceSheets.filter((_, i) => i !== idx) }))}
                className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-white border border-gray-200 shadow-sm flex items-center justify-center text-gray-500 hover:text-red-600"
              >
                <FiX size={13} />
              </button>
            </div>
          ))}
          {showAttendanceSlot && form.attendanceSheets.length < MAX_ATTENDANCE_SHEETS && (
            <UploadSlot
              label={`Attendance Sheet ${form.attendanceSheets.length + 1}`}
              url=""
              uploading={uploadingKey === "attendance"}
              onUpload={async (file) => {
                const url = await uploadFile(file, "attendance");
                if (url) {
                  setForm((p) => ({ ...p, attendanceSheets: [...p.attendanceSheets, url] }));
                  setShowAttendanceSlot(false);
                }
              }}
            />
          )}
        </div>
        {!showAttendanceSlot && form.attendanceSheets.length < MAX_ATTENDANCE_SHEETS && (
          <button
            type="button"
            onClick={() => setShowAttendanceSlot(true)}
            className="flex items-center gap-1.5 text-xs font-semibold text-gray-600 hover:text-gray-900"
          >
            <FiPlus size={13} /> Add another sheet
          </button>
        )}
      </section>

      <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 shadow-lg z-20">
        <div className="max-w-4xl mx-auto px-4 py-3 flex justify-end gap-3">
          <button
            onClick={handleSaveDraft}
            disabled={saving || generating}
            className="px-4 py-2.5 text-sm font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors flex items-center gap-2 disabled:opacity-50"
          >
            <FiSave /> {saving ? "Saving…" : "Save Draft"}
          </button>
          <button
            onClick={handleGenerate}
            disabled={generating || saving}
            className="px-6 py-2.5 text-sm font-semibold text-white rounded-lg transition-colors flex items-center gap-2 disabled:opacity-50"
            style={{ backgroundColor: BRAND }}
          >
            <FiDownload /> {generating ? "Generating…" : "Generate Report (PDF)"}
          </button>
        </div>
      </div>
    </div>
  );
}
