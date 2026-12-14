"use client";

import * as React from "react";
import { useMemo, useState } from "react";
import { FiChevronDown, FiSearch, FiX } from "react-icons/fi";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

const PopoverPanel = PopoverContent as React.ComponentType<
  React.ComponentPropsWithoutRef<"div"> & {
    align?: "start" | "center" | "end";
    sideOffset?: number;
  }
>;

export interface MultiSelectOption {
  value: string;
  label: string;
  meta?: string;
}

interface MultiSelectFilterProps {
  label: string;
  placeholder: string;
  pluralLabel?: string;
  options: MultiSelectOption[];
  selected: string[];
  onChange: (next: string[]) => void;
  searchable?: boolean;
  emptyText?: string;
  triggerClassName?: string;
  popoverClassName?: string;
  disabled?: boolean;
}

/**
 * Viewport-aware multi-select checkbox filter built on Radix Popover.
 * Uses native checkboxes inside <fieldset>/<label> for accessible keyboard
 * and screen-reader semantics.
 */
export function MultiSelectFilter({
  label,
  placeholder,
  pluralLabel = "selected",
  options,
  selected,
  onChange,
  searchable = false,
  emptyText = "No options available",
  triggerClassName,
  popoverClassName,
  disabled = false,
}: MultiSelectFilterProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        opt.value.toLowerCase().includes(q) ||
        (opt.meta && opt.meta.toLowerCase().includes(q))
    );
  }, [options, query]);

  const selectedSet = useMemo(() => new Set(selected), [selected]);

  const toggleValue = (value: string) => {
    const next = new Set(selected);
    if (next.has(value)) next.delete(value);
    else next.add(value);
    onChange(Array.from(next));
  };

  const selectAllVisible = () => {
    const next = new Set(selected);
    filteredOptions.forEach((o) => next.add(o.value));
    onChange(Array.from(next));
  };

  const clearAll = () => {
    onChange([]);
  };

  const summaryText = useMemo(() => {
    if (selected.length === 0) return placeholder;
    if (selected.length === 1) {
      return options.find((o) => o.value === selected[0])?.label || selected[0];
    }
    return `${selected.length} ${pluralLabel}`;
  }, [selected, options, placeholder, pluralLabel]);

  const showSearch = searchable || options.length > 8;

  return (
    <Popover
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        if (!nextOpen) setQuery("");
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          aria-label={label}
          className={cn(
            "h-9 px-3 text-[13px] border border-gray-200 rounded-md bg-white text-gray-700 flex items-center justify-between gap-2 shadow-sm hover:border-gray-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gray-900 disabled:opacity-50 disabled:cursor-not-allowed transition-colors",
            selected.length > 0 && "border-gray-400 text-gray-900 font-medium",
            triggerClassName
          )}
        >
          <span className="truncate">{summaryText}</span>
          <span className="flex items-center gap-1 flex-shrink-0">
            {selected.length > 0 && (
              <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-gray-900 text-white leading-none">
                {selected.length}
              </span>
            )}
            <FiChevronDown size={13} className="text-gray-400" />
          </span>
        </button>
      </PopoverTrigger>
      <PopoverPanel
        align="start"
        className={cn(
          "w-72 p-0 bg-white border border-gray-200 rounded-lg shadow-lg overflow-hidden",
          popoverClassName
        )}
      >
        {showSearch && (
          <div className="p-2 border-b border-gray-100 bg-gray-50/70">
            <div className="relative">
              <FiSearch
                size={13}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`Filter ${label.toLowerCase()}…`}
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                className="w-full h-8 pl-8 pr-7 text-[12px] bg-white border border-gray-200 rounded-md text-gray-800 placeholder:text-gray-400 focus:outline-none focus:border-gray-400"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Clear filter search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700"
                >
                  <FiX size={12} />
                </button>
              )}
            </div>
          </div>
        )}

        <div className="flex items-center justify-between px-3 py-1.5 border-b border-gray-100 bg-gray-50/40 text-[11px]">
          <button
            type="button"
            onClick={selectAllVisible}
            disabled={filteredOptions.length === 0}
            className="font-medium text-gray-700 hover:text-gray-900 disabled:opacity-40"
          >
            Select all{query ? " shown" : ""}
          </button>
          <button
            type="button"
            onClick={clearAll}
            disabled={selected.length === 0}
            className="font-medium text-red-600 hover:text-red-700 disabled:opacity-40"
          >
            Clear selection
          </button>
        </div>

        <fieldset className="max-h-64 overflow-y-auto py-1">
          <legend className="sr-only">{label}</legend>
          {filteredOptions.length === 0 ? (
            <p className="px-3 py-4 text-center text-[12px] text-gray-400">
              {emptyText}
            </p>
          ) : (
            filteredOptions.map((opt) => {
              const checked = selectedSet.has(opt.value);
              return (
                <label
                  key={opt.value}
                  className={cn(
                    "flex items-center gap-2.5 px-3 py-2 text-[12px] cursor-pointer hover:bg-gray-50 transition-colors",
                    checked && "bg-gray-50/80"
                  )}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleValue(opt.value)}
                    className="h-3.5 w-3.5 rounded border-gray-300 text-red-700 focus:ring-red-600 accent-[#970003] flex-shrink-0"
                  />
                  <span className="flex-1 text-gray-800 truncate" title={opt.label}>
                    {opt.label}
                  </span>
                  {opt.meta && (
                    <span className="text-[11px] text-gray-400 flex-shrink-0">
                      {opt.meta}
                    </span>
                  )}
                </label>
              );
            })
          )}
        </fieldset>
      </PopoverPanel>
    </Popover>
  );
}
