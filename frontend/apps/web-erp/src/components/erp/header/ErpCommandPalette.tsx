"use client";

import type { WorkspaceContextDto } from "@japra/api-contract";
import { CornerDownLeft, GitBranch, Search, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import type { SelectedScope } from "@/components/erp/WorkspaceContextProvider";
import { ErpModal } from "@/components/erp/shared/ErpOverlay";
import { buildDdnsNavigation } from "@/lib/workspace/ddnsNav";

interface CommandEntry {
  id: string;
  kind: "route" | "scope";
  title: string;
  subtitle: string;
  href?: string;
  scopeValue?: SelectedScope;
}

interface ErpCommandPaletteProps {
  open: boolean;
  context: WorkspaceContextDto;
  selectedScope: SelectedScope;
  onSelectScope: (scope: SelectedScope) => void;
  onClose: () => void;
}

function buildCommandEntries(
  context: WorkspaceContextDto,
  selectedScope: SelectedScope,
): CommandEntry[] {
  const entries: CommandEntry[] = [];
  const groups = buildDdnsNavigation(context, selectedScope);

  for (const group of groups) {
    for (const item of group.items) {
      if (!item.implemented || item.locked) continue;

      if (item.children && item.children.length > 0) {
        for (const sub of item.children) {
          if (sub.locked) continue;
          entries.push({
            id: `route:${sub.key}`,
            kind: "route",
            title: sub.label,
            subtitle: `${group.label} › ${item.label}`,
            href: sub.href,
          });
        }
      } else {
        entries.push({
          id: `route:${item.key}`,
          kind: "route",
          title: item.label,
          subtitle: group.label,
          href: item.href,
        });
      }
    }
  }

  entries.push(
    {
      id: "route:profile-settings",
      kind: "route",
      title: "Profile & Display Name",
      subtitle: "Account › Settings",
      href: "/profile/security?tab=profile",
    },
    {
      id: "route:profile-security",
      kind: "route",
      title: "Security & 2FA",
      subtitle: "Account › Profile",
      href: "/profile/security",
    },
  );

  const isTrialTa =
    context.user.is_tenant_admin && (context.tenant?.status ?? "").toUpperCase() === "TRIAL";

  if ((context.user.is_tenant_admin && !isTrialTa) || (!context.user.is_tenant_admin && context.deputy !== null)) {
    entries.push({
      id: "scope:ALL",
      kind: "scope",
      title: `All business units (${context.organization.business_units.length})`,
      subtitle: "Switch workspace scope",
      scopeValue: "ALL",
    });

    for (const unit of context.organization.business_units) {
      for (const branch of unit.branches) {
        entries.push({
          id: `scope:${branch.id}`,
          kind: "scope",
          title: `${unit.name} › ${branch.name} (${branch.code})`,
          subtitle: `Switch branch · ${branch.timezone}`,
          scopeValue: branch.id,
        });
      }
    }
  }

  return entries;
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

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allEntries.slice(0, 12);
    return allEntries
      .filter(
        (entry) =>
          entry.title.toLowerCase().includes(q) || entry.subtitle.toLowerCase().includes(q),
      )
      .slice(0, 12);
  }, [allEntries, query]);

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
          <Search className="size-4 shrink-0 text-muted" aria-hidden />
          <input
            ref={inputRef}
            id="erp-command-palette-search"
            name="command_search"
            aria-label="Search pages, modules, or branches"
            type="text"
            autoComplete="off"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            placeholder="Search pages, modules, or branches..."
            className="w-full bg-transparent text-sm text-ink placeholder:text-muted focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="rounded-md p-1 text-muted hover:bg-surface-2 hover:text-ink"
          >
            <X className="size-4" aria-hidden />
          </button>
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
                  <button
                    type="button"
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => executeEntry(entry)}
                    className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-xs transition ${
                      isSelected
                        ? "bg-[var(--sidebar-active-bg)] text-ink"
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
                  </button>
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
