"use client";

import type { RoleSummaryDto } from "@japra/api-contract";
import { Lock, PenLine } from "lucide-react";

interface RoleListSidebarProps {
  roles: RoleSummaryDto[];
  selectedRoleId: string | null;
  loading: boolean;
  onSelect: (roleId: string) => void;
}

export function RoleListSidebar({
  roles,
  selectedRoleId,
  loading,
  onSelect,
}: RoleListSidebarProps) {
  return (
    <div className="space-y-2 rounded-2xl border border-line bg-surface p-3">
      {loading ? (
        <p className="p-2 text-xs text-muted">Loading roles...</p>
      ) : (
        roles.map((role) => {
          const active = role.id === selectedRoleId;
          return (
            <button
              key={role.id}
              type="button"
              onClick={() => onSelect(role.id)}
              className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition ${
                active
                  ? "border-accent/60 bg-accent-soft text-ink"
                  : "border-transparent bg-bg/50 text-muted hover:border-line hover:text-ink"
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <p className="truncate text-xs font-semibold text-ink">{role.name}</p>
                  {role.requires_signature ? (
                    <span
                      title="Requires digital signature (Settings -> Signature)"
                      className="inline-flex shrink-0 items-center gap-0.5 rounded bg-tint-mint px-1.5 py-0.5 font-mono text-[9px] font-medium text-[var(--tint-ink-mint)]"
                    >
                      <PenLine className="size-2.5" aria-hidden />
                      SIG
                    </span>
                  ) : null}
                </div>
                <p className="truncate font-mono text-[10px] text-muted">
                  {role.code} · {role.member_count ?? 0} members
                </p>
              </div>
              {role.is_built_in ? (
                <Lock className="size-3.5 shrink-0 text-muted" aria-hidden />
              ) : (
                <span className="rounded bg-tint-lavender px-1.5 py-0.5 font-mono text-[9.5px] text-[var(--tint-ink-lavender)]">
                  Custom
                </span>
              )}
            </button>
          );
        })
      )}
    </div>
  );
}
