"use client";

import type { WorkspaceContextDto } from "@japra/api-contract";
import { X } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import type { SelectedScope } from "@/components/erp/WorkspaceContextProvider";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSearchInput } from "@/components/erp/shared/forms/ErpSearchInput";
import { ErpModal } from "@/components/erp/shared/overlays/ErpOverlay";
import { CommandPaletteFooter } from "./CommandPaletteFooter";
import { CommandPaletteResults } from "./CommandPaletteResults";
import {
  buildCommandEntries,
  filterCommandEntries,
  groupCommandEntries,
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
      backdropClassName="bg-[var(--overlay-backdrop)] backdrop-blur-md"
      panelClassName="w-full max-w-[580px]"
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
  const listRef = useRef<HTMLDivElement>(null);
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

  const sections = useMemo(() => groupCommandEntries(filtered), [filtered]);

  const orderedEntries = useMemo(
    () => sections.flatMap((section) => section.items),
    [sections],
  );

  useEffect(() => {
    const timer = window.setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 10);
    return () => window.clearTimeout(timer);
  }, []);

  const clampedIndex = Math.min(activeIndex, Math.max(orderedEntries.length - 1, 0));
  const activeEntry = orderedEntries[clampedIndex];
  const activeEntryId = activeEntry ? `erp-cmd-opt-${activeEntry.id}` : undefined;

  useEffect(() => {
    const listEl = listRef.current;
    if (!listEl) return;
    const activeEl = listEl.querySelector<HTMLElement>(`[data-command-index="${clampedIndex}"]`);
    activeEl?.scrollIntoView({ block: "nearest" });
  }, [clampedIndex]);

  function clearSearch() {
    setQuery("");
    setActiveIndex(0);
    inputRef.current?.focus({ preventScroll: true });
  }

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
      setActiveIndex((prev) =>
        orderedEntries.length === 0 ? 0 : (prev + 1) % orderedEntries.length,
      );
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) =>
        orderedEntries.length === 0
          ? 0
          : (prev - 1 + orderedEntries.length) % orderedEntries.length,
      );
    } else if (e.key === "Home") {
      e.preventDefault();
      setActiveIndex(0);
    } else if (e.key === "End") {
      e.preventDefault();
      setActiveIndex(Math.max(orderedEntries.length - 1, 0));
    } else if (e.key === "Enter" && activeEntry) {
      e.preventDefault();
      executeEntry(activeEntry);
    }
  }

  return (
    <div
      className="w-full overflow-hidden rounded-[22px] bg-[var(--glass-strong)] shadow-[var(--erp-command-shadow)] ring-1 ring-line backdrop-blur-xl"
      onKeyDown={handleKeyDown}
    >
      <div className="flex items-center gap-3 border-b border-line px-5 py-4">
        <ErpSearchInput
          ref={inputRef}
          variant="bare"
          id="erp-command-palette-search"
          name="command_search"
          role="combobox"
          aria-expanded={true}
          aria-controls="erp-command-palette-list"
          aria-activedescendant={activeEntryId}
          aria-label="Search pages, modules, or branches"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActiveIndex(0);
          }}
          placeholder="Search pages, modules, or branches..."
          containerClassName="min-w-0 flex-1"
          iconClassName="size-[18px] text-muted transition-colors group-focus-within:text-ink"
          className="text-[15px] font-medium tracking-[-0.01em] text-ink caret-accent placeholder:text-muted/75 [&::-webkit-search-cancel-button]:hidden"
        />

        {query.length > 0 ? (
          <ErpButton
            variant="ghost"
            rounded="full"
            size="xs"
            onClick={clearSearch}
            aria-label="Clear search"
            className="size-6 shrink-0 bg-surface-2/80 p-0 text-muted hover:bg-surface-3 hover:text-ink"
          >
            <X weight="bold" className="size-3.5" aria-hidden />
          </ErpButton>
        ) : null}

        <ErpButton
          variant="surface"
          size="xs"
          rounded="lg"
          onClick={onClose}
          aria-label="Close quick search"
          className="shrink-0 bg-surface-2/80 px-2 py-1 font-mono text-[10px] tracking-[0.04em] text-muted hover:text-ink"
        >
          ESC
        </ErpButton>
      </div>

      <CommandPaletteResults
        listRef={listRef}
        sections={sections}
        query={query}
        activeIndex={clampedIndex}
        onHoverIndex={setActiveIndex}
        onSelectEntry={executeEntry}
        onClearSearch={clearSearch}
      />

      <CommandPaletteFooter resultCount={orderedEntries.length} />
    </div>
  );
}
