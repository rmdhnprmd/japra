"use client";

import { ArrowBendDownLeft } from "@phosphor-icons/react";
import type { RefObject } from "react";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSolidIcon } from "@/components/erp/shared/ui/ErpSolidIcon";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import type { CommandEntry, CommandSection } from "./commandPaletteEntries";

interface CommandPaletteResultsProps {
  listRef: RefObject<HTMLDivElement | null>;
  sections: readonly CommandSection[];
  query: string;
  activeIndex: number;
  onHoverIndex: (index: number) => void;
  onSelectEntry: (entry: CommandEntry) => void;
  onClearSearch: () => void;
}

function highlightMatch(text: string, rawQuery: string) {
  const q = rawQuery.trim();
  if (!q) return text;
  const idx = text.toLowerCase().indexOf(q.toLowerCase());
  if (idx === -1) return text;

  const before = text.slice(0, idx);
  const match = text.slice(idx, idx + q.length);
  const after = text.slice(idx + q.length);

  return (
    <>
      {before}
      <mark className="bg-transparent font-semibold text-accent">{match}</mark>
      {after}
    </>
  );
}

function CommandPaletteEmptyState({
  query,
  onClearSearch,
}: {
  query: string;
  onClearSearch: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      <div className="flex size-10 items-center justify-center rounded-xl bg-surface-2 text-muted">
        <ErpSolidIcon name="search" solid={false} className="size-5" />
      </div>
      <p className="mt-3 text-[13.5px] font-medium text-ink">
        No results for &ldquo;{query}&rdquo;
      </p>
      <p className="mt-1 text-xs text-muted">
        Try a module name, page title, or branch code.
      </p>
      <ErpButton
        type="button"
        variant="surface"
        size="xs"
        rounded="lg"
        onClick={onClearSearch}
        className="mt-4"
      >
        Clear search
      </ErpButton>
    </div>
  );
}

function CommandPaletteRow({
  entry,
  query,
  flatIndex,
  isSelected,
  onHover,
  onSelect,
}: {
  entry: CommandEntry;
  query: string;
  flatIndex: number;
  isSelected: boolean;
  onHover: () => void;
  onSelect: () => void;
}) {
  return (
    <li>
      <ErpButton
        id={`erp-cmd-opt-${entry.id}`}
        type="button"
        variant="ghost"
        rounded="xl"
        fullWidth
        role="option"
        aria-selected={isSelected}
        data-command-index={flatIndex}
        onMouseEnter={onHover}
        onClick={onSelect}
        className={`justify-between gap-3 px-3 py-2.5 text-left font-normal transition-colors duration-150 ${
          isSelected
            ? "bg-surface-2/90 text-ink ring-1 ring-line/80 hover:bg-surface-2/90"
            : "text-muted hover:bg-surface-2/50 hover:text-ink"
        }`}
      >
        <span className="flex min-w-0 items-center gap-3">
          <span
            className={`flex size-8 shrink-0 items-center justify-center rounded-[10px] transition-colors duration-150 ${
              isSelected
                ? "bg-accent-soft text-accent"
                : "bg-surface-2/80 text-muted"
            }`}
          >
            <ErpSolidIcon
              name={entry.icon}
              solid={isSelected}
              className="size-4"
            />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-[13.5px] font-medium leading-snug text-ink">
              {highlightMatch(entry.title, query)}
            </span>
            <span className="mt-0.5 block truncate text-[11.5px] text-muted">
              {entry.subtitle}
            </span>
          </span>
        </span>

        <span className="flex shrink-0 items-center gap-2">
          {entry.isCurrentScope ? (
            <ErpStatusBadge
              tone="surface"
              mono={false}
              className="gap-1.5 border-line px-2 py-0.5 text-[10.5px] font-medium text-muted"
            >
              <span className="size-1.5 rounded-full bg-positive" aria-hidden />
              Current
            </ErpStatusBadge>
          ) : null}
          {isSelected ? (
            <ArrowBendDownLeft
              weight="regular"
              className="size-3.5 shrink-0 text-muted"
              aria-hidden
            />
          ) : null}
        </span>
      </ErpButton>
    </li>
  );
}

export function CommandPaletteResults({
  listRef,
  sections,
  query,
  activeIndex,
  onHoverIndex,
  onSelectEntry,
  onClearSearch,
}: CommandPaletteResultsProps) {
  let runningIndex = 0;

  return (
    <div
      ref={listRef}
      id="erp-command-palette-list"
      role="listbox"
      aria-label="Quick search results"
      className="max-h-[360px] overflow-y-auto overscroll-contain p-2.5"
    >
      {sections.length === 0 ? (
        <CommandPaletteEmptyState query={query} onClearSearch={onClearSearch} />
      ) : (
        sections.map((section, sectionIdx) => (
          <div key={section.group} role="group" aria-label={section.label}>
            <div
              className={`px-3 pb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted/80 ${
                sectionIdx === 0 ? "pt-1" : "pt-3"
              }`}
            >
              {section.label}
            </div>
            <ul className="space-y-0.5">
              {section.items.map((entry) => {
                const flatIndex = runningIndex++;
                return (
                  <CommandPaletteRow
                    key={entry.id}
                    entry={entry}
                    query={query}
                    flatIndex={flatIndex}
                    isSelected={flatIndex === activeIndex}
                    onHover={() => onHoverIndex(flatIndex)}
                    onSelect={() => onSelectEntry(entry)}
                  />
                );
              })}
            </ul>
          </div>
        ))
      )}
    </div>
  );
}
