"use client";

import type { RoleSummaryDto } from "@japra/api-contract";
import { Lock, PenLine } from "lucide-react";
import { ErpSelectableChip } from "@/components/erp/shared/forms/ErpSelectableChip";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
import { cn } from "@/lib/utils";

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
        <ErpStatusBox
          message="Loading roles..."
          variant="dashed"
          className="border-none p-2 text-left"
        />
      ) : (
        roles.map((role) => {
          const active = role.id === selectedRoleId;
          return (
            <ErpSelectableChip
              key={role.id}
              selected={active}
              variant="tile"
              onClick={() => onSelect(role.id)}
              className={cn(
                "w-full justify-between gap-2 rounded-xl px-3 py-2.5",
                active
                  ? "border-accent/60 bg-accent-soft text-ink"
                  : "border-transparent bg-bg/50 text-muted hover:border-line hover:text-ink",
              )}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <p className="truncate text-xs font-semibold text-ink">{role.name}</p>
                  {role.requires_signature ? (
                    <ErpStatusBadge
                      tone="mint"
                      shape="rounded"
                      title="Requires digital signature (Settings -> Signature)"
                      className="shrink-0 gap-0.5 px-1.5 py-0.5 text-[9px] font-medium"
                    >
                      <PenLine className="size-2.5" aria-hidden />
                      SIG
                    </ErpStatusBadge>
                  ) : null}
                </div>
                <p className="truncate font-mono text-[10px] text-muted">
                  {role.code} · {role.member_count ?? 0} members
                </p>
              </div>
              {role.is_built_in ? (
                <Lock className="size-3.5 shrink-0 text-muted" aria-hidden />
              ) : (
                <ErpStatusBadge
                  tone="lavender"
                  shape="rounded"
                  className="px-1.5 py-0.5 text-[9.5px] font-normal"
                >
                  Custom
                </ErpStatusBadge>
              )}
            </ErpSelectableChip>
          );
        })
      )}
    </div>
  );
}
