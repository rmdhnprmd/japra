"use client";

import type { WorkspaceContextDto } from "@japra/api-contract";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSolidIcon } from "@/components/erp/shared/ui/ErpSolidIcon";

interface DashboardHeaderActionsProps {
  user: WorkspaceContextDto["user"];
  tenant: WorkspaceContextDto["tenant"];
  isPurging: boolean;
  onPurgeSampleData: () => void;
}

export function DashboardHeaderActions({
  user,
  tenant,
  isPurging,
  onPurgeSampleData,
}: DashboardHeaderActionsProps) {
  if (!user.is_tenant_admin || tenant?.status !== "TRIAL" || !tenant.has_sample_data) {
    return null;
  }

  return (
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
  );
}
