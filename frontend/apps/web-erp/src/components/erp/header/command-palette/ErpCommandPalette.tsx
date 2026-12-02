"use client";

import type { WorkspaceContextDto } from "@japra/api-contract";
import { CornerDownLeft, GitBranch, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import type { SelectedScope } from "@/components/erp/WorkspaceContextProvider";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSearchInput } from "@/components/erp/shared/forms/ErpSearchInput";
import { ErpModal } from "@/components/erp/shared/overlays/ErpOverlay";
import {
  buildCommandEntries,
  filterCommandEntries,
  type CommandEntry,
} from "./commandPaletteEntries";

interface ErpCommandPaletteProps {
  open: boolean;
  context: WorkspaceContextDto;
  selectedScope: SelectedScope;
  onSelectScope: (scope: SelectedScope) => void;
  onClose: () => void;
}

export function ErpCommandPalette({
  open,
  context,
  selectedScope,
  onSelectScope,
  onClose,
}: ErpCommandPaletteProps) {
  return (
    <ErpModal
      open={open}
      onClose={onClose}
      variant="command"
      ariaLabel="Quick navigation command palette"
      panelClassName="w-full max-w-lg"
    >
      <ErpCommandPaletteContent
        context={context}
        selectedScope={selectedScope}
        onSelectScope={onSelectScope}
        onClose={onClose}
      />
    </ErpModal>
  );
}

function ErpCommandPaletteContent({
  context,
  selectedScope,
  onSelectScope,
  onClose,
}: Omit<ErpCommandPaletteProps, "open">) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  const allEntries = useMemo(
    () => buildCommandEntries(context, selectedScope),
    [context, selectedScope],
  );

  const filtered = useMemo(
    () => filterCommandEntries(allEntries, query),
    [allEntries, query],
  );

  useEffect(() => {
    const timer = window.setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 10);
    return () => window.clearTimeout(timer);
  }, []);

  const clampedIndex = Math.min(activeIndex, Math.max(filtered.length - 1, 0));

  function executeEntry(entry: CommandEntry) {
    if (entry.kind === "route" && entry.href) {
      router.push(entry.href);
    } else if (entry.kind === "scope" && entry.scopeValue !== undefined) {
      onSelectScope(entry.scopeValue);
    }
    onClose();
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (filtered.length === 0 ? 0 : (prev + 1) % filtered.length));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) =>
        filtered.length === 0 ? 0 : (prev - 1 + filtered.length) % filtered.length,
      );
    } else if (e.key === "Enter" && filtered[clampedIndex]) {
      e.preventDefault();
      executeEntry(filtered[clampedIndex]);
    }
  }

  return (
    <div
      className="w-full overflow-hidden rounded-2xl border border-line-strong bg-surface shadow-[var(--shadow-glass)]"
      onKeyDown={handleKeyDown}
    >
      <div className="flex items-center gap-2.5 border-b border-line px-4 py-3">
        <ErpSearchInput
          ref={inputRef}
          variant="bare"
          id="erp-command-palette-search"
          name="command_search"
          aria-label="Search pages, modules, or branches"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActiveIndex(0);
          }}
          placeholder="Search pages, modules, or branches..."
          containerClassName="min-w-0 flex-1"
        />
        <ErpButton
          variant="ghost"
          onClick={onClose}
          aria-label="Close command palette"
          className="rounded-md p-1"
        >
          <X className="size-4" aria-hidden />
        </ErpButton>
      </div>

      <ul className="max-h-80 overflow-y-auto p-2">
        {filtered.length === 0 ? (
          <li className="px-3 py-6 text-center text-xs text-muted">
            No pages or branches match &ldquo;{query}&rdquo;.
          </li>
        ) : (
          filtered.map((entry, idx) => {
            const isSelected = idx === clampedIndex;
            return (
              <li key={entry.id}>
                <ErpButton
                  variant="ghost"
                  fullWidth
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => executeEntry(entry)}
                  className={`justify-between gap-3 px-3 py-2 text-left font-normal ${
                    isSelected
                      ? "bg-[var(--sidebar-active-bg)] text-ink hover:bg-[var(--sidebar-active-bg)]"
                      : "text-muted hover:bg-surface-2 hover:text-ink"
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    {entry.kind === "scope" ? (
                      <GitBranch className="size-3.5 shrink-0 text-accent" aria-hidden />
                    ) : null}
                    <span className="min-w-0">
                      <span className="block truncate font-medium text-ink">{entry.title}</span>
                      <span className="block truncate text-[10.5px] text-muted">
                        {entry.subtitle}
                      </span>
                    </span>
                  </span>
                  {isSelected ? (
                    <CornerDownLeft className="size-3.5 shrink-0 text-muted" aria-hidden />
                  ) : null}
                </ErpButton>
              </li>
            );
          })
        )}
      </ul>

      <div className="flex items-center justify-between border-t border-line bg-surface-2/60 px-4 py-2 font-mono text-[10px] text-muted">
        <span>↑↓ Navigate · ↵ Open</span>
        <span>ESC Close</span>
      </div>
    </div>
  );
}
