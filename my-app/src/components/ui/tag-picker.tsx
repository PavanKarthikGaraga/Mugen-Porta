"use client";

import * as React from "react";
import { useMemo, useRef, useState } from "react";
import { FiPlus, FiX } from "react-icons/fi";
import type { FieldControlProps } from "@/components/ui/form-field";
import { cn } from "@/lib/utils";

export const countWords = (text: string) => (text.trim() ? text.trim().split(/\s+/).length : 0);
const clean = (text: string) => text.replace(/\s+/g, " ").trim();
const sameText = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

interface TagPickerProps {
  value: string[];
  onChange: (next: string[]) => void;
  suggestions: string[];
  /** Text typed but not added yet. Held by the parent so it is never lost on save. */
  draft: string;
  onDraftChange: (text: string) => void;
  maxWords: number;
  /** Singular noun for messages, e.g. "competency". */
  noun: string;
  placeholder?: string;
  control: FieldControlProps;
}

/**
 * Searchable multi-select with removable chips. Type to filter the suggestions,
 * press Enter or comma to add (own wording is fine), or paste a whole list.
 */
export function TagPicker({ value, onChange, suggestions, draft, onDraftChange, maxWords, noun, placeholder, control }: TagPickerProps) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [message, setMessage] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = `${control.id}-list`;

  const isPicked = (text: string) => value.some((v) => sameText(v, text));
  const query = clean(draft);

  const options = useMemo(() => {
    const q = query.toLowerCase();
    const left = suggestions.filter((s) => !value.some((v) => sameText(v, s)));
    if (!q) return left;
    // Matches at the start of the text first, then anywhere in it.
    return [
      ...left.filter((s) => s.toLowerCase().startsWith(q)),
      ...left.filter((s) => !s.toLowerCase().startsWith(q) && s.toLowerCase().includes(q)),
    ];
  }, [suggestions, value, query]);

  const canCreate = !!query && !isPicked(query) && !suggestions.some((s) => sameText(s, query)) && countWords(query) <= maxWords;
  const rows = canCreate ? [...options, query] : options;
  const quickPicks = suggestions.filter((s) => !isPicked(s)).slice(0, 6);

  const tooLong = (text: string) => `"${text}" is too long: use ${maxWords} words or fewer.`;

  /** Adds what it can; anything over the word limit stays in the box to be shortened. */
  const addMany = (texts: string[]) => {
    const next = [...value];
    const rejected: string[] = [];
    let duplicate = "";
    for (const raw of texts) {
      const text = clean(raw);
      if (!text) continue;
      if (countWords(text) > maxWords) { rejected.push(text); continue; }
      const known = suggestions.find((s) => sameText(s, text)) ?? text;
      if (next.some((v) => sameText(v, known))) { duplicate = known; continue; }
      next.push(known);
    }
    if (next.length !== value.length) onChange(next);
    onDraftChange(rejected.join(", "));
    setMessage(rejected.length ? tooLong(rejected[0]) : duplicate ? `"${duplicate}" is already added.` : "");
    setActive(-1);
  };

  /** Leaving the box adds a finished entry, but not a half-typed search like "lea". */
  const onBlur = () => {
    setOpen(false);
    setActive(-1);
    if (!query) return;
    const searching = options.length > 0 && !options.some((s) => sameText(s, query));
    if (searching) setMessage(`"${query}" isn't added yet. Press Enter to add it, or pick from the list.`);
    else addMany(draft.split(","));
  };

  const remove = (index: number) => {
    onChange(value.filter((_, i) => i !== index));
    setMessage("");
    inputRef.current?.focus();
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setOpen(true);
      if (rows.length) setActive((i) => (e.key === "ArrowDown" ? (i + 1) % rows.length : i <= 0 ? rows.length - 1 : i - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (open && active >= 0 && rows[active]) addMany([rows[active]]);
      else if (query) addMany(draft.split(","));
    } else if (e.key === "Escape" && open) {
      e.stopPropagation();
      setOpen(false);
      setActive(-1);
    } else if (e.key === "Backspace" && !draft && value.length) {
      remove(value.length - 1);
    }
  };

  const showList = open && rows.length > 0;

  return (
    <div>
      <div className="relative">
        <div
          onClick={() => inputRef.current?.focus()}
          className={cn(
            "flex min-h-11 cursor-text flex-wrap items-center gap-1.5 rounded-lg border border-gray-200 bg-white p-1.5 transition-[border-color,box-shadow] hover:border-gray-300 focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/20",
            (control["aria-invalid"] || message) && "border-red-500 hover:border-red-500"
          )}
        >
          {value.map((tag, i) => (
            <span key={`${tag}-${i}`} className="inline-flex max-w-full items-center gap-0.5 rounded-md bg-brand-soft py-0.5 pl-2.5 pr-0.5 text-sm font-medium text-red-800">
              <span className="truncate">{tag}</span>
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); remove(i); }}
                aria-label={`Remove ${tag}`}
                className="flex h-7 w-7 items-center justify-center rounded text-red-700 hover:bg-red-100 md:h-6 md:w-6"
              >
                <FiX size={13} />
              </button>
            </span>
          ))}
          <input
            ref={inputRef}
            {...control}
            type="text"
            role="combobox"
            autoComplete="off"
            aria-autocomplete="list"
            aria-expanded={showList}
            aria-controls={listId}
            aria-activedescendant={showList && active >= 0 ? `${listId}-${active}` : undefined}
            value={draft}
            placeholder={value.length ? "Add another…" : placeholder}
            onFocus={() => setOpen(true)}
            onClick={() => setOpen(true)}
            onBlur={onBlur}
            onKeyDown={onKeyDown}
            onChange={(e) => {
              const text = e.target.value;
              setOpen(true);
              setActive(-1);
              // A comma finishes an entry, like Enter does.
              if (text.includes(",") && !message) addMany(text.split(","));
              else { onDraftChange(text); setMessage(""); }
            }}
            onPaste={(e) => {
              const text = e.clipboardData.getData("text");
              if (!/[\n,;\t•]/.test(text)) return;
              e.preventDefault();
              addMany([...(query ? [draft] : []), ...text.split(/[\n,;\t•]+/)]);
            }}
            className="h-8 min-w-[9rem] flex-1 bg-transparent px-1.5 text-base text-gray-900 outline-none placeholder:text-gray-400 md:text-sm"
          />
        </div>

        {showList && (
          <ul
            id={listId}
            role="listbox"
            aria-label={`Suggestions for ${noun}`}
            className="absolute left-0 right-0 top-full z-30 mt-1 max-h-60 overflow-y-auto rounded-lg border border-gray-200 bg-white p-1 shadow-lg"
          >
            {rows.map((option, i) => {
              const custom = canCreate && i === rows.length - 1;
              return (
                <li
                  key={`${option}-${custom}`}
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={i === active}
                  ref={i === active ? (el) => { el?.scrollIntoView({ block: "nearest" }); } : undefined}
                  // Keeps focus in the text box, so blur doesn't add half-typed text.
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => { addMany([option]); inputRef.current?.focus(); }}
                  onMouseEnter={() => setActive(i)}
                  className={cn("flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-sm text-gray-700", i === active && "bg-gray-100 text-gray-900")}
                >
                  {custom ? <><FiPlus size={14} className="shrink-0 text-brand" /> Add &ldquo;{option}&rdquo;</> : option}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <p aria-live="polite" className={cn("text-xs font-medium text-red-600", message && !control["aria-invalid"] && "mt-1.5")}>{control["aria-invalid"] ? "" : message}</p>

      {quickPicks.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5" aria-label={`Quick picks for ${noun}`} role="group">
          {quickPicks.map((s) => (
            <button
              key={s}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => { onChange([...value, s]); setMessage(""); }}
              className="inline-flex min-h-8 items-center gap-1 rounded-full border border-dashed border-gray-300 px-2.5 text-xs font-medium text-gray-600 transition-colors hover:border-brand hover:text-brand"
            >
              <FiPlus size={11} aria-hidden /> {s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
