"use client";
import { useState, useEffect, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { FiSave, FiArrowLeft, FiPlus, FiTrash2, FiUpload, FiLink, FiFileText, FiRefreshCw, FiEye, FiCheck, FiAlertCircle, FiLock } from "react-icons/fi";
import Link from "next/link";
import { SDG_MAP, LEVELS } from "@/app/Data/activities-mock";
import { Button } from "@/components/ui/button";
import { FormField, FormSection } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { LEVEL_STYLES } from "@/components/ui/level-badge";
import { ListEditor } from "@/components/ui/list-editor";
import { NativeSelect } from "@/components/ui/native-select";
import { Skeleton } from "@/components/ui/skeleton";
import { TagPicker } from "@/components/ui/tag-picker";
import { Textarea } from "@/components/ui/textarea";
import { COMPETENCY_SUGGESTIONS, GRADUATE_ATTRIBUTE_SUGGESTIONS } from "@/lib/activitySuggestions";
import { cn } from "@/lib/utils";
import ActivityPreview from "./ActivityPreview";
import {
  type ActivityForm, type FieldName, type FormErrors, MIN_ITEMS, OUTCOME_WORDS, SECTIONS, TAG_WORDS,
  blankActivity, normalizeActivity, savedEntries, toPayload, validateActivity,
} from "./activityForm";

// Domain prefix used only as a fallback when creating the very first
// activity for a brand-new sub-category (one with no existing activities to
// derive a prefix from). Every domain that already has activities gets its
// real sub-categories + code prefixes from /api/activities/subcategories
// instead -- see fetchSubcategories below.
const DOMAIN_CODE_PREFIX: Record<string, string> = {
  TEC: "TECH", ESO: "ESO", LCH: "LCH", HWB: "HWB", IIE: "IIE",
  "DEPT. CLUBS": "DEP", "MHS. CLUBS": "MHS"
};

interface DynamicSubcategory { category: string; code_prefix: string; activity_count: number; }
interface LeadSeries { category: string; code_prefix: string; club_name?: string; domain?: string; activity_count: number; }

interface ActivityEditorProps {
  activityId?: string;
  initialData?: any;
  role?: "admin" | "lead" | "council";
}

const codePrefixOf = (code: string) => String(code || "").replace(/[0-9]+$/, "");

/** A value the person can see but not change here. */
function LockedValue({ value, note }: { value: string; note: string }) {
  return (
    <div className="flex h-10 items-center justify-between gap-3 rounded-lg border border-gray-200 bg-gray-50 px-3 text-sm">
      <span className="truncate font-medium text-gray-800">{value}</span>
      <span className="flex shrink-0 items-center gap-1 text-xs text-gray-500"><FiLock size={11} aria-hidden /> {note}</span>
    </div>
  );
}

function RowsHeader({ title, hint, children }: { title: string; hint: string; children: React.ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <div>
        <h3 className="text-sm font-semibold text-gray-800">{title}</h3>
        <p className="text-xs text-gray-500">{hint}</p>
      </div>
      <div className="flex gap-2">{children}</div>
    </div>
  );
}

const removeButton = "flex h-10 w-9 shrink-0 items-center justify-center rounded-lg text-gray-400 transition-colors hover:bg-red-50 hover:text-red-600";

export default function ActivityEditor({ activityId, initialData, role = "admin" }: ActivityEditorProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(!!activityId && !initialData);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploadingIdx, setUploadingIdx] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  // Which resource row the chosen PDF goes to; null adds a new row.
  const pendingUploadIdx = useRef<number | null>(null);

  const isNew = !activityId && !initialData;
  const isLead = role === "lead";
  const apiPrefix = isLead ? "/api/dashboard/lead/samam/activities" : "/api/activities";
  const listHref = `/dashboard/${role}/samam/activities`;
  const originalCode = initialData?.code || activityId || "";
  const [leadClubName, setLeadClubName] = useState<string>("");
  const [leadClubDomain, setLeadClubDomain] = useState<string>("");
  const [subCategory, setSubCategory] = useState<string>("");
  const [generatingCode, setGeneratingCode] = useState(false);
  const [dynamicSubcategories, setDynamicSubcategories] = useState<DynamicSubcategory[]>([]);
  const [loadingSubcategories, setLoadingSubcategories] = useState(false);
  const [addingNewSubcategory, setAddingNewSubcategory] = useState(false);
  const [newSubcategoryLabel, setNewSubcategoryLabel] = useState("");
  const [newSubcategoryAbbr, setNewSubcategoryAbbr] = useState("");
  const [showPreview, setShowPreview] = useState(false);
  const [subCategoryLoaded, setSubCategoryLoaded] = useState(false);

  const [leadSeries, setLeadSeries] = useState<LeadSeries[]>([]);
  const [leadSeriesLoaded, setLeadSeriesLoaded] = useState(false);

  const [formData, setFormData] = useState<ActivityForm>(() => ({ ...blankActivity(isLead), ...normalizeActivity(initialData) }));
  const [saved, setSaved] = useState(() => savedEntries(normalizeActivity(initialData)));
  // Text typed in a picker but not added yet, so saving can't silently drop it.
  const [drafts, setDrafts] = useState({ competencies: "", ga: "" });

  // Errors appear after the first try to save, then clear as each is fixed.
  const [attempted, setAttempted] = useState(false);
  const [serverErrors, setServerErrors] = useState<FormErrors>({});
  const [dirty, setDirty] = useState(false);

  const problems = useMemo(() => validateActivity(formData, { saved, drafts }), [formData, saved, drafts]);
  const errors: FormErrors = attempted ? { ...problems, ...serverErrors } : serverErrors;
  const errorCount = Object.keys(errors).length;

  /** An edit made by the person, as opposed to something the form filled in. */
  const edit = (patch: Partial<ActivityForm>) => {
    setDirty(true);
    setFormData(prev => ({ ...prev, ...patch }));
    setServerErrors(prev => {
      const touched = Object.keys(patch).filter(k => k in prev);
      if (!touched.length) return prev;
      const next = { ...prev };
      touched.forEach(k => delete next[k as FieldName]);
      return next;
    });
  };

  // Warn before a refresh or closed tab throws away unsaved edits.
  useEffect(() => {
    if (!dirty || saving) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, saving]);

  useEffect(() => {
    if (activityId && !initialData) {
      let cancelled = false;
      fetch(`${apiPrefix}/${encodeURIComponent(activityId)}`)
        .then(async (r) => ({ ok: r.ok, d: await r.json().catch(() => ({})) }))
        .then(({ ok, d }) => {
          if (cancelled) return;
          const row = d?.success && d?.data ? d.data : d;
          if (!ok || !row || (!row.code && !row.title)) {
            setLoadError(d?.error || d?.message || "This activity couldn't be loaded.");
          } else {
            const loaded = normalizeActivity(row);
            setFormData(prev => ({ ...prev, ...loaded }));
            setSaved(savedEntries(loaded));
            // Editing keeps the activity's own series selected.
            if (row.code) setSubCategory(codePrefixOf(row.code));
          }
          setLoading(false);
        })
        .catch(() => {
          if (cancelled) return;
          setLoadError("This activity couldn't be loaded. Check your connection and try again.");
          setLoading(false);
        });
      return () => { cancelled = true; };
    }
  }, [activityId, initialData, apiPrefix]);

  // Leads: domain, category and code series all come from the club (see
  // getLeadActivitySeries on the server) -- nothing to pick for a single club.
  useEffect(() => {
    if (!isLead) return;
    fetch("/api/dashboard/lead/samam/activities")
      .then(r => r.json())
      .then(d => {
        if (d.clubName) setLeadClubName(d.clubName);
        const clubDomain = d.clubDomain || "";
        if (clubDomain) setLeadClubDomain(clubDomain);
        const series: LeadSeries[] = Array.isArray(d.series) ? d.series : [];
        setLeadSeries(series);
        setLeadSeriesLoaded(true);
        if (isNew) {
          const first = series[0];
          if (first) {
            applyLeadSeries(first);
          } else if (clubDomain) {
            setFormData(prev => ({ ...prev, domain: clubDomain }));
          }
        }
      })
      .catch(() => { setLeadSeriesLoaded(true); toast.error("Couldn't load your club details"); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLead, isNew]);

  function applyLeadSeries(sr: LeadSeries) {
    setSubCategory(sr.code_prefix);
    setFormData(prev => ({ ...prev, category: sr.category, ...(sr.domain ? { domain: sr.domain } : {}) }));
    generateCode(sr.code_prefix);
  }

  // Sub-category options: fetched from the server for the current domain.
  // Skip the fetch if the domain hasn't been resolved yet (empty string) to
  // avoid an erroneous TEC fetch before the lead's real domain loads.
  useEffect(() => {
    if (!formData.domain || isLead) return;
    setLoadingSubcategories(true);
    fetch(`/api/activities/subcategories?domain=${encodeURIComponent(formData.domain)}`)
      .then(r => r.json())
      .then(d => setDynamicSubcategories(d.subcategories || []))
      .catch(() => setDynamicSubcategories([]))
      .finally(() => setLoadingSubcategories(false));
  }, [formData.domain, isLead]);

  // Auto-select the initial sub-category when editing an existing activity
  useEffect(() => {
    if (!isNew && !subCategoryLoaded && dynamicSubcategories.length > 0 && formData.category) {
      let match = dynamicSubcategories.find(s => originalCode.startsWith(s.code_prefix));
      if (!match) match = dynamicSubcategories.find(s => s.category === formData.category);
      if (match) {
        setSubCategory(match.code_prefix);
        setSubCategoryLoaded(true);
      }
    }
  }, [dynamicSubcategories, isNew, subCategoryLoaded, formData.category, originalCode]);

  // Now takes the code prefix directly (e.g. "TECH-CYB", derived from real
  // existing activities) rather than synthesizing one from a hardcoded
  // domain+abbreviation pair.
  const generateCode = async (prefix: string) => {
    setGeneratingCode(true);
    try {
      const r = await fetch(`/api/activities/next-code?prefix=${encodeURIComponent(prefix)}`);
      const d = await r.json();
      if (d.code) {
        setFormData(prev => ({ ...prev, code: d.code }));
        setServerErrors(({ code: _fixed, ...rest }) => rest);
      }
    } catch { /* silently skip — user can edit manually */ }
    finally { setGeneratingCode(false); }
  };

  const handleDomainChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const domain = e.target.value;
    edit({ domain, ...(isNew ? { code: "", category: "" } : {}) });
    if (isNew) {
      setSubCategory("");
      setAddingNewSubcategory(false);
      setNewSubcategoryLabel("");
      setNewSubcategoryAbbr("");
    }
  };

  // Select value is the code_prefix (e.g. "TECH-CYB") since that's what
  // uniquely identifies an existing club/series and is what generateCode
  // needs directly.
  const handleSubCategoryChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const value = e.target.value;
    if (value === "__new__") {
      setAddingNewSubcategory(true);
      setSubCategory("");
      return;
    }
    setAddingNewSubcategory(false);
    setSubCategory(value);
    if (!value) return;
    const match = dynamicSubcategories.find(s => s.code_prefix === value);
    if (match) edit({ category: match.category });

    if (!isNew && originalCode.startsWith(value)) edit({ code: originalCode });
    else generateCode(value);
  };

  // For a genuinely new club/series with no existing activities to derive a
  // prefix from -- admin supplies both the category name and a short code.
  const handleNewSubcategoryConfirm = () => {
    if (!newSubcategoryLabel.trim() || !newSubcategoryAbbr.trim()) {
      toast.error("Enter both a name and a short code for the new sub-category");
      return;
    }
    const abbr = newSubcategoryAbbr.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (!abbr) { toast.error("Short code must contain letters or numbers"); return; }
    const prefix = `${DOMAIN_CODE_PREFIX[formData.domain] ?? formData.domain}-${abbr}`;
    edit({ category: newSubcategoryLabel.trim() });
    setSubCategory(prefix);
    setAddingNewSubcategory(false);
    generateCode(prefix);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    edit({ [e.target.name]: e.target.value });
  };

  const toggleSdg = (num: number) => edit({
    sdgs: formData.sdgs.includes(num) ? formData.sdgs.filter(n => n !== num) : [...formData.sdgs, num].sort((a, b) => a - b),
  });

  // Timeline, tasks and resources are lists of small objects edited in place.
  type RowList = "timeline" | "assignments" | "resources";
  const addRow = (list: RowList, row: any) => edit({ [list]: [...formData[list], row] });
  const updateRow = (list: RowList, index: number, key: string, value: string) =>
    edit({ [list]: formData[list].map((r, i) => (i === index ? { ...r, [key]: value } : r)) });
  const removeRow = (list: RowList, index: number) => edit({ [list]: formData[list].filter((_, i) => i !== index) });

  const addAssignment = () => {
    const today = new Date().toLocaleDateString("en-CA");
    addRow("assignments", {
      id: Date.now(), title: "", description: "", type: "submission",
      startDate: today, startTime: "09:00",
      endDate: today, endTime: "23:59"
    });
  };

  const choosePdf = (index: number | null) => {
    pendingUploadIdx.current = index;
    fileInputRef.current?.click();
  };

  const handlePdfUpload = async (target: number | null, file: File) => {
    if (file.size > 10 * 1024 * 1024) { toast.error("File too large (max 10 MB)"); return; }
    const index = target ?? formData.resources.length;
    setUploadingIdx(index);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok || !data.url) { toast.error(data.error || "Upload failed"); return; }
      setDirty(true);
      // From `prev`, so edits made while it was uploading are kept.
      setFormData(prev => ({
        ...prev,
        resources: target === null
          ? [...prev.resources, { id: Date.now(), type: "pdf", title: file.name, url: data.url }]
          : prev.resources.map((r, i) => (i === target ? { ...r, url: data.url, title: r.title || file.name } : r)),
      }));
      toast.success("PDF uploaded");
    } catch { toast.error("Upload error"); }
    finally { setUploadingIdx(null); }
  };

  /** Scrolls to the first problem on the page and puts the cursor in it. */
  const showFirstError = (found: FormErrors) => {
    const first = SECTIONS.flatMap(s => s.fields).find(f => found[f]);
    if (!first) return;
    requestAnimationFrame(() => {
      const field = document.getElementById(`field-${first}`);
      field?.scrollIntoView({ behavior: "smooth", block: "center" });
      field?.querySelector<HTMLElement>("input:not([type=hidden]), select, textarea, button")?.focus({ preventScroll: true });
    });
  };

  const handleSave = async () => {
    setAttempted(true);
    setServerErrors({});
    if (Object.keys(problems).length) {
      showFirstError(problems);
      return;
    }

    try {
      setSaving(true);
      const res = await fetch(isNew ? apiPrefix : `${apiPrefix}/${encodeURIComponent(activityId || originalCode)}`, {
        method: isNew ? "POST" : "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(toPayload(formData)),
      });
      const data = await res.json();
      if (data.success) {
        setDirty(false);
        toast.success(isNew ? "Activity created" : "Activity updated");
        router.push(listHref);
      } else {
        const message = data.error || data.message || "Please try again.";
        if (data.field) {
          const found = { [data.field]: message } as FormErrors;
          setServerErrors(found);
          showFirstError(found);
        } else {
          toast.error(`Couldn't save the activity. ${message}`);
        }
      }
    } catch { toast.error("Couldn't save the activity. Check your connection; nothing you typed is lost."); }
    finally { setSaving(false); }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl space-y-5" role="status" aria-label="Loading activity">
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-96 w-full rounded-2xl" />
        <Skeleton className="h-60 w-full rounded-2xl" />
      </div>
    );
  }

  // An empty form here would let a save overwrite the activity with blanks.
  if (loadError) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-gray-100 bg-white p-8 text-center shadow-sm">
        <FiAlertCircle size={28} className="mx-auto text-red-600" aria-hidden />
        <h1 className="mt-3 text-lg font-bold text-gray-900">Couldn&apos;t open this activity</h1>
        <p className="mt-1 text-sm text-gray-500">{loadError}</p>
        <div className="mt-5 flex justify-center gap-2">
          <Button variant="outline" asChild><Link href={listHref}>Back to activities</Link></Button>
          <Button onClick={() => window.location.reload()}>Try again</Button>
        </div>
      </div>
    );
  }

  const sectionDone = (id: string) => {
    const section = SECTIONS.find(s => s.id === id);
    return !!section && section.fields.every(f => !problems[f]);
  };
  const endsBeforeStart = formData.start_time && formData.end_time && formData.end_time <= formData.start_time;
  const outcomeCount = formData.outcomes.filter(o => o.trim()).length;

  // Options for a lead: the club's series, plus (when editing) the activity's
  // own series if it isn't one of them.
  const leadOptions: LeadSeries[] = [...leadSeries];
  if (isLead && !isNew && formData.code) {
    const own = codePrefixOf(formData.code);
    if (own && !leadOptions.some(o => o.code_prefix === own)) {
      leadOptions.unshift({ category: formData.category, code_prefix: own, activity_count: 0 });
    }
  }

  return (
    <div className="mx-auto max-w-6xl">
      {/* Hidden file input for PDF upload */}
      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf"
        className="hidden"
        tabIndex={-1}
        aria-hidden
        onChange={e => {
          const file = e.target.files?.[0];
          if (file) handlePdfUpload(pendingUploadIdx.current, file);
          e.target.value = "";
        }}
      />

      <header className="mb-5 flex items-start gap-3">
        <Button variant="outline" size="icon" asChild>
          <Link
            href={listHref}
            aria-label="Back to activities"
            onClick={e => { if (dirty && !window.confirm("Leave without saving? Your changes to this activity will be lost.")) e.preventDefault(); }}
          >
            <FiArrowLeft />
          </Link>
        </Button>
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-gray-900 sm:text-2xl">{isNew ? "New activity" : "Edit activity"}</h1>
          <p className="truncate text-sm text-gray-500">
            {isNew ? <>Fields marked <span className="text-red-600">*</span> are required.</> : `${formData.code} · ${formData.title}`}
          </p>
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_200px]">
        <div className="min-w-0 space-y-5">
          <FormSection id="basics" step={1} title="Basic details" description="What the activity is and who it's pitched at." done={sectionDone("basics")}>
            <div className="grid gap-5 md:grid-cols-2">
              {/* Domain: fixed for leads, free for admin/council */}
              <FormField name="domain" label="Domain" required error={errors.domain} group={isLead}>
                {c => isLead ? (
                  <LockedValue value={formData.domain || leadClubDomain || "Loading…"} note="From your club" />
                ) : (
                  <NativeSelect {...c} value={formData.domain} onChange={handleDomainChange}>
                    <option value="TEC">TEC — Technical</option>
                    <option value="LCH">LCH — Liberal Arts &amp; Cultural</option>
                    <option value="ESO">ESO — Extension &amp; Society</option>
                    <option value="IIE">IIE — Innovation &amp; Entrepreneurship</option>
                    <option value="HWB">HWB — Health &amp; Wellbeing</option>
                    <option value="DEPT. CLUBS">Engineering Dept.</option>
                    <option value="MHS. CLUBS">MHS Dept.</option>
                  </NativeSelect>
                )}
              </FormField>

              <FormField name="category" label="Sub-category" required error={errors.category} group={isLead && leadOptions.length <= 1}>
                {c => {
                  if (isLead) {
                    if (!leadSeriesLoaded) return <LockedValue value="Loading…" note="From your club" />;
                    if (leadOptions.length <= 1) return <LockedValue value={leadOptions[0]?.category || formData.category || leadClubName || "—"} note="From your club" />;
                    return (
                      <NativeSelect
                        {...c}
                        value={subCategory}
                        onChange={e => {
                          const sr = leadOptions.find(o => o.code_prefix === e.target.value);
                          if (!sr) return;
                          setDirty(true);
                          if (!isNew && originalCode.startsWith(sr.code_prefix)) {
                            setSubCategory(sr.code_prefix);
                            edit({ category: sr.category, code: originalCode, ...(sr.domain ? { domain: sr.domain } : {}) });
                          } else {
                            applyLeadSeries(sr);
                          }
                        }}
                      >
                        {leadOptions.map(o => (
                          <option key={`${o.category}|${o.code_prefix}`} value={o.code_prefix}>
                            {o.category}{o.club_name && o.club_name !== o.category ? ` — ${o.club_name}` : ""} ({o.code_prefix})
                          </option>
                        ))}
                      </NativeSelect>
                    );
                  }
                  if (addingNewSubcategory) {
                    return (
                      <div className="flex flex-wrap gap-2">
                        <Input {...c} autoFocus placeholder="New sub-category name" value={newSubcategoryLabel} onChange={e => setNewSubcategoryLabel(e.target.value)} className="min-w-40 flex-1" />
                        <Input aria-label="Short code" placeholder="Code, e.g. CYB" value={newSubcategoryAbbr} onChange={e => setNewSubcategoryAbbr(e.target.value)} className="w-36" />
                        <Button onClick={handleNewSubcategoryConfirm}>Use</Button>
                        <Button variant="ghost" onClick={() => setAddingNewSubcategory(false)}>Cancel</Button>
                      </div>
                    );
                  }
                  // A sub-category just added here isn't in the server's list yet.
                  const listed = dynamicSubcategories.some(s => s.code_prefix === subCategory);
                  return (
                    <NativeSelect {...c} value={subCategory} onChange={handleSubCategoryChange} disabled={loadingSubcategories}>
                      <option value="">{loadingSubcategories ? "Loading…" : "Select sub-category…"}</option>
                      {subCategory && !listed && <option value={subCategory}>{formData.category} ({subCategory})</option>}
                      {dynamicSubcategories.map(s => (
                        <option key={s.code_prefix} value={s.code_prefix}>
                          {s.category} ({s.code_prefix}) · {s.activity_count} {s.activity_count === 1 ? "activity" : "activities"}
                        </option>
                      ))}
                      <option value="__new__">+ Add new sub-category…</option>
                    </NativeSelect>
                  );
                }}
              </FormField>

              <FormField name="title" label="Title" required error={errors.title} className="md:col-span-2">
                {c => <Input {...c} name="title" value={formData.title} onChange={handleChange} placeholder="e.g. Introduction to Web Security" />}
              </FormField>

              {/* Activity Code — auto-generated from the sub-category,
                  editable both when creating and when editing an existing
                  activity. Changing the code on an existing activity also
                  re-points every enrollment, club mapping, submission, and
                  report that referenced the old one (handled server-side). */}
              <FormField
                name="code"
                label="Activity code"
                required
                error={errors.code}
                className="md:col-span-2"
                hint={isNew
                  ? subCategory ? "Next free code for this sub-category. You can change it." : "Filled in for you once a sub-category is chosen."
                  : "Changing the code also updates every enrolment, mapping, submission and report linked to this activity."}
              >
                {c => (
                  <div className="flex max-w-sm gap-2">
                    <Input {...c} name="code" value={formData.code} onChange={handleChange} readOnly={generatingCode} className="font-mono" />
                    {subCategory && (
                      <Button variant="outline" size="icon" onClick={() => { setDirty(true); generateCode(subCategory); }} disabled={generatingCode} aria-label="Get the next free code" title="Get the next free code">
                        <FiRefreshCw className={generatingCode ? "animate-spin" : ""} />
                      </Button>
                    )}
                  </div>
                )}
              </FormField>

              <FormField
                name="samam_level"
                label="Activity level"
                required
                group
                error={errors.samam_level}
                className="md:col-span-2"
                hint={!isNew && !formData.samam_level ? `This activity has no SAMAM level yet${formData.difficulty ? ` (it was marked "${formData.difficulty}")` : ""}. Choose one to save your changes.` : undefined}
              >
                {c => (
                  <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                    {LEVELS.map(level => {
                      const selected = formData.samam_level === level.name;
                      return (
                        <label
                          key={level.id}
                          className={cn(
                            "flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand/40",
                            selected ? "border-brand bg-brand-soft" : errors.samam_level ? "border-red-300 hover:border-red-400" : "border-gray-200 hover:border-gray-300 hover:bg-gray-50"
                          )}
                        >
                          <input
                            type="radio"
                            name="samam_level"
                            value={level.name}
                            checked={selected}
                            onChange={handleChange}
                            aria-describedby={c["aria-describedby"]}
                            required
                            className="mt-0.5 h-4 w-4 shrink-0 accent-brand"
                          />
                          <span className="min-w-0">
                            <span className="flex items-center gap-1.5 text-sm font-semibold text-gray-900">
                              {level.name}
                              <span aria-hidden className={cn("h-2 w-2 rounded-full", LEVEL_STYLES[level.name]?.dot)} />
                            </span>
                            <span className="mt-0.5 block text-xs leading-snug text-gray-500">{level.description}</span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </FormField>

              <FormField name="description" label="Description" required error={errors.description} className="md:col-span-2" hint="Students read this in the catalogue. Say what they'll do and what they'll get out of it.">
                {c => <Textarea {...c} name="description" value={formData.description} onChange={handleChange} rows={4} />}
              </FormField>

              <FormField name="sdc_credits" label="SAMAM points" required error={errors.sdc_credits} hint={role !== "admin" ? "Only an admin can change the points." : undefined}>
                {c => <Input {...c} type="number" inputMode="numeric" min={0} name="sdc_credits" value={formData.sdc_credits} onChange={handleChange} onWheel={e => e.currentTarget.blur()} disabled={role !== "admin"} />}
              </FormField>
              <FormField name="max_seats" label="Seats" required error={errors.max_seats} hint="Use 0 for no limit.">
                {c => <Input {...c} type="number" inputMode="numeric" min={0} name="max_seats" value={formData.max_seats} onChange={handleChange} onWheel={e => e.currentTarget.blur()} />}
              </FormField>
            </div>
          </FormSection>

          <FormSection id="schedule" step={2} title="Schedule & venue" description="When and where, and who can sign up." done={sectionDone("schedule")}>
            <div className="grid gap-5 md:grid-cols-2">
              <FormField name="activity_date" label="Date" required error={errors.activity_date}>
                {c => <Input {...c} type="date" name="activity_date" value={formData.activity_date} onChange={handleChange} />}
              </FormField>
              <FormField name="venue" label="Venue" required error={errors.venue}>
                {c => <Input {...c} name="venue" value={formData.venue} onChange={handleChange} placeholder="e.g. Seminar Hall, C-Block" />}
              </FormField>
              <FormField name="start_time" label="Start time" required error={errors.start_time}>
                {c => <Input {...c} type="time" name="start_time" value={formData.start_time} onChange={handleChange} />}
              </FormField>
              <FormField name="end_time" label="End time" required error={errors.end_time}>
                {c => (
                  <>
                    <Input {...c} type="time" name="end_time" value={formData.end_time} onChange={handleChange} />
                    {endsBeforeStart && <p className="mt-1.5 text-xs font-medium text-amber-700">This is not after the start time. Check it&apos;s right.</p>}
                  </>
                )}
              </FormField>
            </div>

            {/* Registration gate */}
            <label className="flex cursor-pointer items-start justify-between gap-4 rounded-xl border border-gray-200 p-4">
              <span>
                <span className="block text-sm font-semibold text-gray-800">Open for registration</span>
                <span className="mt-0.5 block max-w-xl text-xs leading-relaxed text-gray-500">
                  On: students can find it in the catalogue and enrol. Off: it&apos;s hidden and new enrolments are
                  refused, but students already enrolled keep it in My Activities.
                </span>
              </span>
              <span className="relative mt-0.5 inline-flex shrink-0">
                <input
                  type="checkbox"
                  role="switch"
                  className="peer sr-only"
                  checked={Number(formData.registration_open) === 1}
                  onChange={e => edit({ registration_open: e.target.checked ? 1 : 0 })}
                />
                <span aria-hidden className="h-6 w-11 rounded-full bg-gray-300 transition-colors after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow after:transition-transform after:content-[''] peer-checked:bg-emerald-600 peer-checked:after:translate-x-5 peer-focus-visible:ring-2 peer-focus-visible:ring-brand/40 peer-focus-visible:ring-offset-2" />
              </span>
            </label>

            {/* Visibility Setting (Admin Only) */}
            {role === "admin" && (
              <FormField name="visibility" label="Who can see and join" className="max-w-md" hint="By default, only students whose club is mapped to this activity.">
                {c => (
                  <NativeSelect {...c} name="visibility" value={formData.visibility} onChange={handleChange}>
                    <option value="club_members_only">Club members only (default)</option>
                    <option value="all_sac">All SAC clubs (TEC, LCH, ESO, IIE, HWB)</option>
                    <option value="all_dept">All Dept. clubs</option>
                    <option value="all_mhs">All MHS clubs</option>
                    <option value="all_students">All students</option>
                  </NativeSelect>
                )}
              </FormField>
            )}
          </FormSection>

          <FormSection id="learning" step={3} title="Learning goals" description="What students gain. These feed their competency profile and reports." done={sectionDone("learning")}>
            <FormField
              name="outcomes"
              label="Learning outcomes"
              required
              group
              error={errors.outcomes}
              aside={`${outcomeCount} added`}
              hint={`At least ${MIN_ITEMS}, up to ${OUTCOME_WORDS} words each. Press Enter for the next one, or paste a whole list at once.`}
            >
              {c => (
                <ListEditor
                  control={c}
                  noun="outcome"
                  maxWords={OUTCOME_WORDS}
                  minRows={MIN_ITEMS}
                  value={formData.outcomes}
                  onChange={outcomes => edit({ outcomes })}
                  isExempt={text => saved.has(text.trim())}
                  placeholders={["e.g. Explain how basic network models work", "e.g. Build and present a working prototype"]}
                />
              )}
            </FormField>

            <FormField
              name="competencies"
              label="Competencies"
              required
              error={errors.competencies}
              aside={`${formData.competencies.length} added`}
              hint={`At least ${MIN_ITEMS}, up to ${TAG_WORDS} words each. Pick from the list or type your own and press Enter.`}
            >
              {c => (
                <TagPicker
                  control={c}
                  noun="competencies"
                  maxWords={TAG_WORDS}
                  placeholder="Search or type, e.g. Leadership"
                  suggestions={COMPETENCY_SUGGESTIONS}
                  value={formData.competencies}
                  onChange={competencies => edit({ competencies })}
                  draft={drafts.competencies}
                  onDraftChange={competencies => setDrafts(d => ({ ...d, competencies }))}
                />
              )}
            </FormField>

            <FormField
              name="ga"
              label="Graduate attributes"
              required
              error={errors.ga}
              aside={`${formData.ga.length} added`}
              hint={`At least ${MIN_ITEMS}, up to ${TAG_WORDS} words each. Pick from the list or type your own and press Enter.`}
            >
              {c => (
                <TagPicker
                  control={c}
                  noun="graduate attributes"
                  maxWords={TAG_WORDS}
                  placeholder="Search or type, e.g. Critical Thinking"
                  suggestions={GRADUATE_ATTRIBUTE_SUGGESTIONS}
                  value={formData.ga}
                  onChange={ga => edit({ ga })}
                  draft={drafts.ga}
                  onDraftChange={ga => setDrafts(d => ({ ...d, ga }))}
                />
              )}
            </FormField>

            <FormField
              name="sdgs"
              label="Sustainable Development Goals"
              required
              group
              error={errors.sdgs}
              aside={`${formData.sdgs.length} chosen`}
              hint={`Choose at least ${MIN_ITEMS}.`}
            >
              {() => (
                <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                  {Object.entries(SDG_MAP).map(([num, name]) => {
                    const n = Number(num);
                    const selected = formData.sdgs.includes(n);
                    return (
                      <button
                        type="button"
                        key={n}
                        aria-pressed={selected}
                        onClick={() => toggleSdg(n)}
                        className={cn(
                          "flex min-h-11 items-center gap-2.5 rounded-lg border px-2.5 py-2 text-left text-xs font-medium transition-colors",
                          selected ? "border-brand bg-brand-soft text-red-800" : "border-gray-200 text-gray-700 hover:border-gray-300 hover:bg-gray-50"
                        )}
                      >
                        <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-xs font-bold", selected ? "bg-brand text-white" : "bg-gray-100 text-gray-600")}>
                          {selected ? <FiCheck size={13} aria-hidden /> : n}
                        </span>
                        <span><span className="sr-only">SDG {n}: </span>{name}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </FormField>
          </FormSection>

          <FormSection id="extras" step={4} title="Timeline, tasks & resources" description="Add these now or come back later." optional done={formData.timeline.length + formData.assignments.length + formData.resources.length > 0}>
            <div>
              <RowsHeader title="Timeline" hint="The running order on the day.">
                <Button variant="outline" size="sm" onClick={() => addRow("timeline", { time: "", activity: "" })}><FiPlus /> Add step</Button>
              </RowsHeader>
              <div className="space-y-2">
                {formData.timeline.map((step, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <Input aria-label={`Step ${idx + 1} time`} placeholder="5:45 PM" value={step.time || ""} onChange={e => updateRow("timeline", idx, "time", e.target.value)} className="w-24 shrink-0 sm:w-32" />
                    <Input aria-label={`Step ${idx + 1} description`} placeholder="What happens" value={step.activity || step.topic || step.title || ""} onChange={e => updateRow("timeline", idx, "activity", e.target.value)} />
                    <button type="button" onClick={() => removeRow("timeline", idx)} aria-label={`Remove step ${idx + 1}`} className={removeButton}><FiTrash2 size={15} /></button>
                  </div>
                ))}
              </div>
            </div>

            <div className="border-t border-gray-100 pt-5">
              <RowsHeader title="Tasks" hint="Students can submit only between the opening time and the deadline.">
                <Button variant="outline" size="sm" onClick={addAssignment}><FiPlus /> Add task</Button>
              </RowsHeader>
              <div className="space-y-3">
                {formData.assignments.map((a, idx) => (
                  <div key={a.id ?? idx} className="space-y-3 rounded-xl border border-gray-200 bg-gray-50 p-3 sm:p-4">
                    <div className="flex items-center gap-2">
                      <Input aria-label={`Task ${idx + 1} title`} placeholder="Task title" value={a.title || ""} onChange={e => updateRow("assignments", idx, "title", e.target.value)} className="font-medium" />
                      <button type="button" onClick={() => removeRow("assignments", idx)} aria-label={`Remove task ${idx + 1}`} className={removeButton}><FiTrash2 size={15} /></button>
                    </div>
                    <Textarea aria-label={`Task ${idx + 1} description`} placeholder="What should students submit? (optional)" value={a.description || ""} onChange={e => updateRow("assignments", idx, "description", e.target.value)} rows={2} className="min-h-16" />
                    <div className="grid gap-3 sm:grid-cols-2">
                      <fieldset>
                        <legend className="mb-1 text-xs font-semibold text-gray-600">Opens</legend>
                        <div className="flex gap-2">
                          <Input type="date" aria-label="Opening date" value={a.startDate || ""} onChange={e => updateRow("assignments", idx, "startDate", e.target.value)} />
                          <Input type="time" aria-label="Opening time" value={a.startTime || "09:00"} onChange={e => updateRow("assignments", idx, "startTime", e.target.value)} className="w-32 shrink-0" />
                        </div>
                      </fieldset>
                      <fieldset>
                        <legend className="mb-1 text-xs font-semibold text-gray-600">Deadline</legend>
                        <div className="flex gap-2">
                          <Input type="date" aria-label="Deadline date" value={a.endDate || a.dueDate || ""} onChange={e => updateRow("assignments", idx, "endDate", e.target.value)} />
                          <Input type="time" aria-label="Deadline time" value={a.endTime || "23:59"} onChange={e => updateRow("assignments", idx, "endTime", e.target.value)} className="w-32 shrink-0" />
                        </div>
                      </fieldset>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="border-t border-gray-100 pt-5">
              <RowsHeader title="Resources" hint="Links, or PDFs up to 10 MB.">
                <Button variant="outline" size="sm" onClick={() => addRow("resources", { id: Date.now(), type: "link", title: "", url: "" })}><FiLink /> Add link</Button>
                <Button variant="outline" size="sm" disabled={uploadingIdx !== null} onClick={() => choosePdf(null)}>
                  <FiUpload /> {uploadingIdx === formData.resources.length ? "Uploading…" : "Upload PDF"}
                </Button>
              </RowsHeader>
              <div className="space-y-2">
                {formData.resources.map((res, idx) => (
                  <div key={res.id ?? idx} className="flex items-center gap-2 rounded-xl border border-gray-200 bg-gray-50 p-2.5">
                    {res.type === "pdf" ? <FiFileText className="shrink-0 text-red-600" size={18} aria-label="PDF" /> : <FiLink className="shrink-0 text-blue-600" size={18} aria-label="Link" />}
                    <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row">
                      <Input aria-label={`Resource ${idx + 1} title`} placeholder="Title" value={res.title || ""} onChange={e => updateRow("resources", idx, "title", e.target.value)} className="sm:w-56" />
                      {res.type === "pdf" ? (
                        <div className="flex min-w-0 flex-1 items-center gap-2">
                          {res.url ? (
                            <a href={res.url} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 truncate text-xs text-blue-600 hover:underline">{res.url.split("/").pop()}</a>
                          ) : (
                            <span className="flex-1 text-xs text-gray-500">No file yet</span>
                          )}
                          <Button variant="outline" size="sm" onClick={() => choosePdf(idx)} disabled={uploadingIdx !== null}>
                            {uploadingIdx === idx ? "Uploading…" : res.url ? "Replace" : "Upload PDF"}
                          </Button>
                        </div>
                      ) : (
                        <Input type="url" aria-label={`Resource ${idx + 1} link`} placeholder="https://…" value={res.url || ""} onChange={e => updateRow("resources", idx, "url", e.target.value)} />
                      )}
                    </div>
                    <button type="button" onClick={() => removeRow("resources", idx)} aria-label={`Remove resource ${idx + 1}`} className={removeButton}><FiTrash2 size={15} /></button>
                  </div>
                ))}
              </div>
            </div>
          </FormSection>
        </div>

        {/* Progress through the required sections */}
        <nav aria-label="Form sections" className="hidden lg:block">
          <ol className="sticky top-6 space-y-1">
            {[...SECTIONS, { id: "extras", title: "Timeline, tasks & resources", fields: [] as FieldName[] }].map((s, i) => {
              const bad = s.fields.filter(f => errors[f]).length;
              const done = s.fields.length > 0 && sectionDone(s.id);
              return (
                <li key={s.id}>
                  <a href={`#${s.id}`} className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium text-gray-600 transition-colors hover:bg-white hover:text-gray-900">
                    <span aria-hidden className={cn("flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-bold", bad ? "bg-red-50 text-red-600" : done ? "bg-emerald-50 text-emerald-700" : "bg-gray-100 text-gray-500")}>
                      {bad ? "!" : done ? <FiCheck size={11} /> : i + 1}
                    </span>
                    <span className="leading-tight">{s.title}{bad > 0 && <span className="block text-xs text-red-600">{bad} to fix</span>}</span>
                  </a>
                </li>
              );
            })}
          </ol>
        </nav>
      </div>

      {/* Always in reach, however long the form gets */}
      <div className="sticky bottom-0 z-10 -mx-4 mt-6 border-t border-gray-200 bg-white px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:mx-0 sm:mb-4 sm:rounded-2xl sm:border sm:shadow-lg">
        <div className="flex items-center gap-2 sm:gap-3">
          <p className="min-w-0 flex-1 text-xs sm:text-sm" aria-live="polite">
            {errorCount > 0 ? (
              <button type="button" onClick={() => showFirstError(errors)} className="inline-flex items-center gap-1.5 text-left font-semibold text-red-600 hover:underline">
                <FiAlertCircle size={15} className="shrink-0" aria-hidden /> {errorCount} {errorCount === 1 ? "field needs" : "fields need"} attention
              </button>
            ) : (
              <span className="text-gray-500">{dirty ? "Unsaved changes" : isNew ? "" : "No changes yet"}</span>
            )}
          </p>
          <Button variant="outline" onClick={() => setShowPreview(true)}><FiEye /> Preview</Button>
          <Button onClick={handleSave} disabled={saving}>
            {saving ? "Saving…" : <><FiSave /> {isNew ? "Create activity" : "Save changes"}</>}
          </Button>
        </div>
      </div>

      <ActivityPreview activity={formData} open={showPreview} onOpenChange={setShowPreview} />
    </div>
  );
}
