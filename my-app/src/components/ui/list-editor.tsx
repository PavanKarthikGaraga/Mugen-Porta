"use client";

import * as React from "react";
import { useEffect, useRef } from "react";
import { FiChevronDown, FiChevronUp, FiPlus, FiTrash2 } from "react-icons/fi";
import type { FieldControlProps } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { countWords } from "@/components/ui/tag-picker";
import { cn } from "@/lib/utils";

interface ListEditorProps {
  value: string[];
  onChange: (next: string[]) => void;
  maxWords: number;
  /** Singular noun for button labels, e.g. "outcome". */
  noun: string;
  placeholders?: string[];
  /** Entries allowed over the limit because they were saved before it existed. */
  isExempt?: (text: string) => boolean;
  /** Blank rows offered while the list is short. */
  minRows?: number;
  control: FieldControlProps;
}

/** One entry per line, without the "1." / "-" / "•" a pasted list comes with. */
export function splitPastedList(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:[-*•‣▪–—]|\(?\d{1,2}[.)])\s*/, "").replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

/**
 * Editable, reorderable list of short sentences. Enter starts the next row,
 * Backspace on an empty row removes it, and pasting several lines fills a row each.
 */
export function ListEditor({ value, onChange, maxWords, noun, placeholders = [], isExempt, minRows = 2, control }: ListEditorProps) {
  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  const rows = value.length >= minRows ? value : [...value, ...Array(minRows - value.length).fill("")];

  // Focus waits for the render that adds or removes the row.
  const pendingFocus = useRef<number | null>(null);
  useEffect(() => {
    if (pendingFocus.current === null) return;
    inputs.current[pendingFocus.current]?.focus();
    pendingFocus.current = null;
  }, [value]);
  const focusRow = (index: number) => { pendingFocus.current = index; };

  const setRow = (index: number, text: string) => onChange(rows.map((r, i) => (i === index ? text : r)));
  const insertAfter = (index: number) => {
    onChange([...rows.slice(0, index + 1), "", ...rows.slice(index + 1)]);
    focusRow(index + 1);
  };
  const removeRow = (index: number) => {
    onChange(rows.filter((_, i) => i !== index));
    focusRow(Math.max(0, index - 1));
  };
  const move = (index: number, by: -1 | 1) => {
    const next = [...rows];
    [next[index], next[index + by]] = [next[index + by], next[index]];
    onChange(next);
  };

  const onPaste = (index: number, e: React.ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData("text");
    if (!/\n/.test(text.trim())) return;
    e.preventDefault();
    const lines = splitPastedList(text);
    const own = rows[index].trim();
    // Fill an empty row in place, keep a filled one, and use up blank rows below.
    const after = rows.slice(index + 1);
    while (after.length && !after[0].trim()) after.shift();
    const before = [...rows.slice(0, index), ...(own ? [rows[index]] : [])];
    onChange([...before, ...lines, ...after]);
    focusRow(before.length + lines.length - 1);
  };

  const iconButton = "flex h-9 w-8 items-center justify-center rounded-md text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700 disabled:pointer-events-none disabled:opacity-30";

  return (
    <div>
      <ol className="space-y-2">
        {rows.map((text, i) => {
          const words = countWords(text);
          const over = words > maxWords && !isExempt?.(text);
          return (
            <li key={i}>
              <div className="flex items-center gap-1.5">
                <span aria-hidden className="w-5 shrink-0 text-right text-xs font-semibold tabular-nums text-gray-400">{i + 1}</span>
                <div className="relative min-w-0 flex-1">
                  <Input
                    ref={(el) => { inputs.current[i] = el; }}
                    id={i === 0 ? control.id : `${control.id}-${i + 1}`}
                    aria-label={`${noun[0].toUpperCase()}${noun.slice(1)} ${i + 1}`}
                    aria-describedby={control["aria-describedby"]}
                    aria-invalid={over || (control["aria-invalid"] && !text.trim() && i < minRows) || undefined}
                    value={text}
                    placeholder={placeholders[i] ?? `Another ${noun}`}
                    onChange={(e) => setRow(i, e.target.value)}
                    onPaste={(e) => onPaste(i, e)}
                    onKeyDown={(e) => {
                      if (e.nativeEvent.isComposing) return;
                      if (e.key === "Enter") {
                        e.preventDefault();
                        if (rows[i + 1] === "") inputs.current[i + 1]?.focus();
                        else if (text.trim()) insertAfter(i);
                      } else if (e.key === "Backspace" && !text && rows.length > minRows) {
                        e.preventDefault();
                        removeRow(i);
                      }
                    }}
                    className="pr-14"
                  />
                  {words > 0 && (
                    <span
                      className={cn("pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs tabular-nums", over ? "font-semibold text-red-600" : "text-gray-400")}
                      title={`${words} of ${maxWords} words`}
                    >
                      {words}/{maxWords}
                    </span>
                  )}
                </div>
                <div className="flex shrink-0">
                  <button type="button" className={iconButton} disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Move ${noun} ${i + 1} up`}><FiChevronUp size={16} /></button>
                  <button type="button" className={cn(iconButton, "hidden sm:flex")} disabled={i === rows.length - 1} onClick={() => move(i, 1)} aria-label={`Move ${noun} ${i + 1} down`}><FiChevronDown size={16} /></button>
                  <button type="button" className={cn(iconButton, "hover:bg-red-50 hover:text-red-600")} disabled={rows.length <= minRows && !text} onClick={() => removeRow(i)} aria-label={`Remove ${noun} ${i + 1}`}><FiTrash2 size={15} /></button>
                </div>
              </div>
              {over && <p className="ml-6.5 mt-1 text-xs font-medium text-red-600">Shorten this to {maxWords} words or fewer ({words} now).</p>}
            </li>
          );
        })}
      </ol>
      <button
        type="button"
        onClick={() => insertAfter(rows.length - 1)}
        className="ml-6.5 mt-2 inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-sm font-semibold text-red-800 transition-colors hover:bg-brand-soft"
      >
        <FiPlus size={15} /> Add {noun}
      </button>
    </div>
  );
}
