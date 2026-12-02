import type { ControlsOverviewDto } from "@japra/api-contract";
import { Clock } from "lucide-react";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { formatDateTimeId } from "@/lib/workspace/formatters";

interface AuditorStatusBoxProps {
  tenant: ControlsOverviewDto["tenant"];
  isPending: boolean;
  onCancelRotation: () => void;
}

export function AuditorStatusBox({
  tenant,
  isPending,
  onCancelRotation,
}: AuditorStatusBoxProps) {
  return (
    <ErpCallout tone="neutral" size="sm" className="text-xs">
      <p className="text-muted">
        Active Email:{" "}
        <span className="font-mono font-semibold text-ink">
          {tenant.auditor_email ?? "Not registered"}
        </span>
      </p>
      {tenant.auditor_pending_email ? (
        <div className="mt-2 space-y-1 border-t border-line pt-2 text-[11.5px]">
          <p className="flex items-center gap-1.5 font-semibold text-[var(--tint-ink-peach)]">
            <Clock className="size-3.5" aria-hidden />
            <span>72-Hour Rotation To: {tenant.auditor_pending_email}</span>
          </p>
          <p className="text-muted">
            Takes effect: {formatDateTimeId(tenant.auditor_rotation_effective_at)}
          </p>
          <ErpButton
            variant="surface"
            size="sm"
            disabled={isPending}
            onClick={onCancelRotation}
            className="mt-1 min-h-8 bg-surface px-2.5 text-[11px] font-semibold"
          >
            Cancel Rotation
          </ErpButton>
        </div>
      ) : null}
    </ErpCallout>
  );
}
