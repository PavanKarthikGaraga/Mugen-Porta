import { normalizeActivityLevel, ACTIVITY_LEVELS } from "@/lib/samamLevels";
import { toISTDateString } from "@/lib/formatSchedule";
import { countWords } from "@/components/ui/tag-picker";

/** The activity form's data: loading rows into it, checking it, and saving it. */

export const OUTCOME_WORDS = 10;
export const TAG_WORDS = 2;
export const MIN_ITEMS = 2;

export interface ActivityForm {
  code: string;
  title: string;
  description: string;
  domain: string;
  category: string;
  samam_level: string;
  /** Legacy value on older activities. Shown for reference, never saved. */
  difficulty: string;
  sdc_credits: number | string;
  max_seats: number | string;
  activity_date: string;
  start_time: string;
  end_time: string;
  venue: string;
  registration_open: number;
  assignments: any[];
  resources: any[];
  outcomes: string[];
  competencies: string[];
  ga: string[];
  sdgs: number[];
  timeline: any[];
  visibility: string;
}

export const blankActivity = (isLead: boolean): ActivityForm => ({
  code: "", title: "", description: "", domain: isLead ? "" : "TEC", category: "",
  samam_level: "", difficulty: "", sdc_credits: 50, max_seats: 50,
  activity_date: "", start_time: "", end_time: "", venue: "", registration_open: 1,
  assignments: [], resources: [], outcomes: [], competencies: [], ga: [], sdgs: [], timeline: [],
  visibility: "club_members_only",
});

function toArray(val: any): any[] | null {
  if (val === null || val === undefined || val === "") return null;
  if (Array.isArray(val)) return val;
  if (typeof val === "string") {
    try { const p = JSON.parse(val); return Array.isArray(p) ? p : null; } catch { return null; }
  }
  return null;
}

// Activity rows reach the editor from three different endpoints (admin,
// council, lead) in slightly different shapes: JSON columns sometimes still
// as strings, outcomes/ga under their legacy names, NULLs for unset text.
// Normalise once, here.
export function normalizeActivity(raw: any): Partial<ActivityForm> {
  if (!raw || typeof raw !== "object") return {};
  const str = (v: any) => (v === null || v === undefined ? "" : String(v));
  // MySQL TIME comes back as "HH:MM:SS"; <input type="time"> wants HH:MM.
  const time = (v: any) => (v ? String(v).slice(0, 5) : "");
  const out: Partial<ActivityForm> = {};
  if (raw.code !== undefined) out.code = str(raw.code);
  if (raw.title !== undefined || raw.name !== undefined) out.title = str(raw.title ?? raw.name);
  if (raw.description !== undefined) out.description = str(raw.description);
  if (raw.domain) out.domain = raw.domain;
  if (raw.category) out.category = raw.category;
  const credits = raw.sdc_credits ?? raw.credits ?? raw.points;
  if (credits !== undefined && credits !== null) out.sdc_credits = Number(credits);
  const seats = raw.max_seats ?? raw.maxEnrollment ?? raw.max_participants;
  if (seats !== undefined && seats !== null) out.max_seats = Number(seats);
  out.samam_level = normalizeActivityLevel(raw.samam_level) ?? "";
  out.difficulty = str(raw.difficulty);
  out.activity_date = toISTDateString(raw.activity_date);
  out.start_time = time(raw.start_time);
  out.end_time = time(raw.end_time);
  out.venue = str(raw.venue);
  if (raw.registration_open !== undefined && raw.registration_open !== null) out.registration_open = Number(raw.registration_open);
  const outcomes = toArray(raw.outcomes) ?? toArray(raw.learning_outcomes);
  if (outcomes) out.outcomes = outcomes.map(String);
  const competencies = toArray(raw.competencies);
  if (competencies) out.competencies = competencies.map(String);
  const ga = toArray(raw.ga) ?? toArray(raw.graduate_attributes);
  if (ga) out.ga = ga.map(String);
  const sdgs = toArray(raw.sdgs);
  if (sdgs) out.sdgs = sdgs.map(Number).filter(n => Number.isFinite(n));
  for (const k of ["assignments", "resources", "timeline"] as const) {
    const arr = toArray(raw[k]);
    if (arr) out[k] = arr;
  }
  if (raw.visibility) out.visibility = raw.visibility;
  return out;
}

const filled = (items: string[]) => items.map(t => t.replace(/\s+/g, " ").trim()).filter(Boolean);

export type FieldName =
  | "domain" | "category" | "code" | "title" | "samam_level" | "description" | "sdc_credits" | "max_seats"
  | "activity_date" | "venue" | "start_time" | "end_time"
  | "outcomes" | "competencies" | "ga" | "sdgs";
export type FormErrors = Partial<Record<FieldName, string>>;

/** Top-to-bottom order on the page, so the first error is the first one seen. */
export const SECTIONS: { id: string; title: string; fields: FieldName[] }[] = [
  { id: "basics",   title: "Basic details",    fields: ["domain", "category", "code", "title", "samam_level", "description", "sdc_credits", "max_seats"] },
  { id: "schedule", title: "Schedule & venue", fields: ["activity_date", "venue", "start_time", "end_time"] },
  { id: "learning", title: "Learning goals",   fields: ["outcomes", "competencies", "ga", "sdgs"] },
];

interface ValidateOptions {
  /** Entries the activity was loaded with. They were saved before the word limits, so they stay valid. */
  saved: Set<string>;
  /** Text typed in a picker but not added. */
  drafts: { competencies: string; ga: string };
}

export function validateActivity(form: ActivityForm, { saved, drafts }: ValidateOptions): FormErrors {
  const errors: FormErrors = {};
  const need = (field: FieldName, value: string, message: string) => { if (!value.trim()) errors[field] = message; };

  need("domain", form.domain, "Choose a domain.");
  need("category", form.category, "Choose a sub-category.");
  // The code is filled in from the sub-category, so ask for that first.
  if (form.category) need("code", form.code, "Enter an activity code.");
  need("title", form.title, "Enter a title.");
  need("description", form.description, "Describe the activity for students.");
  if (!ACTIVITY_LEVELS.includes(form.samam_level)) errors.samam_level = "Choose one of the six levels.";

  const points = Number(form.sdc_credits);
  if (String(form.sdc_credits).trim() === "" || !Number.isFinite(points) || points < 0) errors.sdc_credits = "Enter the points as a number, 0 or more.";
  const seats = Number(form.max_seats);
  if (String(form.max_seats).trim() === "" || !Number.isInteger(seats) || seats < 0) errors.max_seats = "Enter a whole number. Use 0 for no limit.";

  need("activity_date", form.activity_date, "Choose the date.");
  need("venue", form.venue, "Enter the venue.");
  need("start_time", form.start_time, "Choose a start time.");
  need("end_time", form.end_time, "Choose an end time.");

  const outcomes = filled(form.outcomes);
  const long = outcomes.findIndex(o => countWords(o) > OUTCOME_WORDS && !saved.has(o));
  if (outcomes.length < MIN_ITEMS) errors.outcomes = `Add at least ${MIN_ITEMS} learning outcomes.`;
  else if (long !== -1) errors.outcomes = `Shorten outcome ${long + 1} to ${OUTCOME_WORDS} words or fewer.`;

  const tags = (field: "competencies" | "ga", plural: string) => {
    const items = filled(form[field]);
    const tooLong = items.find(t => countWords(t) > TAG_WORDS && !saved.has(t));
    if (drafts[field].trim()) errors[field] = `"${drafts[field].trim()}" isn't added yet. ${countWords(drafts[field]) > TAG_WORDS ? `Shorten it to ${TAG_WORDS} words` : "Press Enter to add it"}, or clear it.`;
    else if (items.length < MIN_ITEMS) errors[field] = `Add at least ${MIN_ITEMS} ${plural}.`;
    else if (tooLong) errors[field] = `Shorten "${tooLong}" to ${TAG_WORDS} words or fewer.`;
  };
  tags("competencies", "competencies");
  tags("ga", "graduate attributes");
  if (form.sdgs.length < MIN_ITEMS) errors.sdgs = `Choose at least ${MIN_ITEMS} goals.`;

  return errors;
}

/** Entries that were already on the activity, see ValidateOptions.saved. */
export const savedEntries = (form: Partial<ActivityForm>) =>
  new Set(filled([...(form.outcomes ?? []), ...(form.competencies ?? []), ...(form.ga ?? [])]));

/** What gets sent: trimmed, without blank rows, and without the legacy difficulty. */
export function toPayload(form: ActivityForm) {
  const { difficulty: _legacy, ...rest } = form;
  const has = (...values: any[]) => values.some(v => String(v ?? "").trim());
  return {
    ...rest,
    code: form.code.trim(),
    title: form.title.trim(),
    description: form.description.trim(),
    venue: form.venue.trim(),
    sdc_credits: Number(form.sdc_credits),
    max_seats: Number(form.max_seats),
    outcomes: filled(form.outcomes),
    competencies: filled(form.competencies),
    ga: filled(form.ga),
    timeline: form.timeline.filter(t => typeof t !== "object" || has(t?.time, t?.activity, t?.topic, t?.title)),
    assignments: form.assignments.filter(a => has(a?.title, a?.description)),
    resources: form.resources.filter(r => has(r?.title, r?.url)),
  };
}
