import * as React from "react";
import { FiAlertCircle, FiCheck } from "react-icons/fi";
import { cn } from "@/lib/utils";

interface FormFieldProps {
  /** Field key. The wrapper gets `id="field-<name>"` so errors can be scrolled to. */
  name: string;
  label: React.ReactNode;
  required?: boolean;
  hint?: React.ReactNode;
  error?: string | null;
  /** Shown on the right of the label, e.g. a counter. */
  aside?: React.ReactNode;
  /** For groups (chips, radios, buttons) that a <label> can't point at. */
  group?: boolean;
  className?: string;
  /** Receives the ids and ARIA props the control needs. */
  children: (control: FieldControlProps) => React.ReactNode;
}

export interface FieldControlProps {
  id: string;
  "aria-invalid": boolean | undefined;
  "aria-describedby": string | undefined;
  "aria-required": boolean | undefined;
}

/** Label, hint and inline error around one control, wired up for screen readers. */
export function FormField({ name, label, required, hint, error, aside, group, className, children }: FormFieldProps) {
  const id = `input-${name}`;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const labelClass = "text-sm font-semibold text-gray-800";
  const labelBody = (
    <>
      {label}
      {required && <span className="ml-0.5 text-red-600" aria-hidden>*</span>}
      {required && <span className="sr-only"> (required)</span>}
    </>
  );
  const control: FieldControlProps = {
    id,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": [error && errorId, hint && hintId].filter(Boolean).join(" ") || undefined,
    "aria-required": required || undefined,
  };

  return (
    <div
      id={`field-${name}`}
      className={cn("min-w-0 scroll-mt-28", className)}
      {...(group ? { role: "group", "aria-labelledby": `${id}-label` } : {})}
    >
      <div className="mb-1.5 flex items-baseline justify-between gap-3">
        {group
          ? <span id={`${id}-label`} className={labelClass}>{labelBody}</span>
          : <label htmlFor={id} className={labelClass}>{labelBody}</label>}
        {aside && <span className="shrink-0 text-xs text-gray-500">{aside}</span>}
      </div>
      {children(control)}
      {error && (
        <p id={errorId} role="alert" className="mt-1.5 flex items-start gap-1.5 text-xs font-medium text-red-600">
          <FiAlertCircle size={13} className="mt-px shrink-0" aria-hidden /> {error}
        </p>
      )}
      {hint && <p id={hintId} className="mt-1.5 text-xs leading-relaxed text-gray-500">{hint}</p>}
    </div>
  );
}

interface FormSectionProps {
  id: string;
  step: number;
  title: string;
  description?: string;
  done?: boolean;
  optional?: boolean;
  action?: React.ReactNode;
  children: React.ReactNode;
}

/** A numbered card grouping related fields; the number turns into a tick when complete. */
export function FormSection({ id, step, title, description, done, optional, action, children }: FormSectionProps) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-24 rounded-2xl border border-gray-100 bg-white shadow-sm">
      <header className="flex flex-wrap items-start gap-3 border-b border-gray-100 px-4 py-4 sm:px-6">
        <span
          aria-hidden
          className={cn(
            "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold transition-colors",
            done ? "bg-emerald-50 text-emerald-700" : "bg-brand-soft text-red-800"
          )}
        >
          {done ? <FiCheck size={14} /> : step}
        </span>
        <div className="min-w-0 flex-1">
          <h2 id={`${id}-title`} className="text-base font-bold text-gray-900">
            {title}
            {optional && <span className="ml-2 text-xs font-medium text-gray-500">Optional</span>}
          </h2>
          {description && <p className="mt-0.5 text-sm text-gray-500">{description}</p>}
        </div>
        {action}
      </header>
      <div className="space-y-6 px-4 py-5 sm:px-6">{children}</div>
    </section>
  );
}
