"use client";

import type { WorkspaceContextDto } from "@japra/api-contract";
import { Check } from "lucide-react";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSolidIcon } from "@/components/erp/shared/ui/ErpSolidIcon";
import type { DashboardSaveStatus } from "./customizer/useDashboardPreferences";

interface DashboardHeaderActionsProps {
  user: WorkspaceContextDto["user"];
  tenant: WorkspaceContextDto["tenant"];
  isPurging: boolean;
  onPurgeSampleData: () => void;
  saveStatus?: DashboardSaveStatus;
}

export function DashboardHeaderActions({
  user,
  tenant,
  isPurging,
  onPurgeSampleData,
  saveStatus = "idle",
}: DashboardHeaderActionsProps) {
  const showPurgeButton =
    user.is_tenant_admin && tenant?.status === "TRIAL" && tenant.has_sample_data;
  const showSaveBadge = saveStatus === "saving" || saveStatus === "saved";

  if (!showSaveBadge && !showPurgeButton) {
    return null;
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {saveStatus === "saving" ? (
        <span className="rounded-full border border-line bg-surface/85 px-2.5 py-1 font-mono text-[11px] text-muted backdrop-blur-sm">
          Saving layout...
        </span>
      ) : saveStatus === "saved" ? (
        <span className="inline-flex items-center gap-1 rounded-full border border-success/30 bg-surface/85 px-2.5 py-1 font-mono text-[11px] text-success backdrop-blur-sm">
          <Check className="size-3" aria-hidden />
          Saved
        </span>
      ) : null}

      {showPurgeButton ? (
        <ErpButton
          type="button"
          variant="surface"
          size="sm"
          rounded="full"
          disabled={isPurging}
          onClick={onPurgeSampleData}
          className="h-9 gap-2 border-warning/40 bg-surface/90 pl-2 pr-3.5 font-semibold shadow-xs backdrop-blur-sm hover:-translate-y-px hover:border-warning hover:bg-tint-peach/80 hover:text-[var(--tint-ink-peach)]"
        >
          <span className="inline-flex size-6 items-center justify-center rounded-full bg-tint-peach text-[var(--tint-ink-peach)]">
            <ErpSolidIcon name="trash" solid className="size-3.5" />
          </span>
          <span>{isPurging ? "Clearing..." : "Clear Trial Sample Data"}</span>
        </ErpButton>
      ) : null}
    </div>
  );
}
