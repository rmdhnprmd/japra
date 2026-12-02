import type { ControlsOverviewDto } from "@japra/api-contract";
import { ShieldAlert } from "lucide-react";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { ErpFormSectionCard } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";

interface RoleConflictsSectionProps {
  conflicts: ControlsOverviewDto["role_conflicts"];
}

export function RoleConflictsSection({ conflicts }: RoleConflictsSectionProps) {
  return (
    <ErpFormSectionCard
      icon={ShieldAlert}
      iconClassName="text-warning"
      title="Active Multi-Role Conflict Alerts"
      headerBorder={false}
      className="space-y-3"
    >
      {conflicts.length === 0 ? (
        <p className="text-xs text-muted">
          No conflicting role combinations detected among active members.
        </p>
      ) : (
        <div className="space-y-2.5">
          {conflicts.map((conflict) => (
            <ErpCallout
              key={conflict.user_id}
              tone="warningSoft"
              className="p-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-ink">
                  {conflict.full_name}{" "}
                  <span className="font-normal text-muted">({conflict.branch_name ?? "Tenant Scope"})</span>
                </p>
                <div className="flex flex-wrap gap-1">
                  {conflict.roles.map((r) => (
                    <ErpStatusBadge
                      key={r}
                      tone="surface"
                      mono
                      shape="rounded"
                      className="border-transparent bg-surface px-2 font-semibold"
                    >
                      {r}
                    </ErpStatusBadge>
                  ))}
                </div>
              </div>
              <ul className="mt-2 list-disc space-y-1 pl-4 text-[11.5px] text-muted">
                {[...conflict.hard_blocks, ...conflict.warnings].map((w, idx) => (
                  <li key={idx}>{w.message}</li>
                ))}
              </ul>
            </ErpCallout>
          ))}
        </div>
      )}
    </ErpFormSectionCard>
  );
}
