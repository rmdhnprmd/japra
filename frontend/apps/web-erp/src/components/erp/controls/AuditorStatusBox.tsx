import type { ControlsOverviewDto } from "@japra/api-contract";
import { Clock } from "lucide-react";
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
    <div className="rounded-xl border border-line bg-surface-2 p-3 text-xs">
      <p className="text-muted">
        Email Aktif:{" "}
        <span className="font-mono font-semibold text-ink">
          {tenant.auditor_email ?? "Belum terdaftar"}
        </span>
      </p>
      {tenant.auditor_pending_email ? (
        <div className="mt-2 space-y-1 border-t border-line pt-2 text-[11.5px]">
          <p className="flex items-center gap-1.5 font-semibold text-[var(--tint-ink-peach)]">
            <Clock className="size-3.5" aria-hidden />
            <span>Rotasi 72 Jam Menuju: {tenant.auditor_pending_email}</span>
          </p>
          <p className="text-muted">
            Efektif otomatis: {formatDateTimeId(tenant.auditor_rotation_effective_at)}
          </p>
          <button
            type="button"
            disabled={isPending}
            onClick={onCancelRotation}
            className="mt-1 inline-flex min-h-8 items-center rounded-lg border border-line bg-surface px-2.5 text-[11px] font-semibold text-ink hover:bg-surface-3"
          >
            Batalkan Rotasi
          </button>
        </div>
      ) : null}
    </div>
  );
}
