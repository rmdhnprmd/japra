import type { PosQuarantinedBatchDto, PosQuarantineDecision } from "@japra/api-contract";
import { ErpButton } from "@/components/erp/shared/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ErpStatusBadge";
import { ErpStatusBox } from "@/components/erp/shared/ErpStatusBox";
import { formatDateTimeId, formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";

interface PosQuarantineBatchListProps {
  batches: PosQuarantinedBatchDto[];
  canReconcileQuarantine: boolean;
  submitting: boolean;
  onReconcileQuarantine: (
    batchId: string,
    payload: { decision: PosQuarantineDecision; notes?: string },
  ) => Promise<boolean>;
}

export function PosQuarantineBatchList({
  batches,
  canReconcileQuarantine,
  submitting,
  onReconcileQuarantine,
}: PosQuarantineBatchListProps) {
  return (
    <section className="space-y-3">
      <h2 className="font-display text-sm font-semibold text-ink">
        Quarantined Transaction Batches ({batches.length})
      </h2>
      {batches.length === 0 ? (
        <ErpStatusBox message="No quarantined batches from lost devices or stale offline transactions (>30 days)." />
      ) : (
        <div className="space-y-3">
          {batches.map((b) => (
            <div key={b.id} className="rounded-2xl border border-line bg-surface p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-ink">
                      QRN-{b.quarantine_batch_id.slice(0, 8)}
                    </span>
                    <ErpStatusBadge tone="danger" mono={false} className="px-2 text-[10.5px] font-medium">
                      {formatEnumLabel(b.reason_code)}
                    </ErpStatusBadge>
                    <ErpStatusBadge tone="neutral" mono={false} className="px-2 text-[10.5px] font-normal text-muted">
                      {formatEnumLabel(b.status)}
                    </ErpStatusBadge>
                  </div>
                  <p className="font-mono text-[11px] text-muted tabular-nums">
                    {b.device?.device_name ?? "Terminal"} · {b.receipt_count}{" "}
                    {b.receipt_count === 1 ? "receipt" : "receipts"} · Total {formatIdr(b.total_amount)} ·{" "}
                    {formatDateTimeId(b.created_at)}
                  </p>
                </div>

                {canReconcileQuarantine && b.status === "PENDING_REVIEW" ? (
                  <div className="flex flex-wrap gap-2">
                    <ErpButton
                      variant="cta"
                      size="sm"
                      disabled={submitting}
                      onClick={() => void onReconcileQuarantine(b.id, { decision: "FORCE_COMMIT_TO_ACTIVE_LEDGER" })}
                      className="text-[11px]"
                    >
                      Commit to Active Ledger
                    </ErpButton>
                    <ErpButton
                      variant="secondary"
                      size="sm"
                      disabled={submitting}
                      onClick={() => void onReconcileQuarantine(b.id, { decision: "RECONCILE_WITH_ADJUSTMENT" })}
                      className="text-[11px]"
                    >
                      Commit with Adjustment
                    </ErpButton>
                    <ErpButton
                      variant="danger"
                      size="sm"
                      disabled={submitting}
                      onClick={() => void onReconcileQuarantine(b.id, { decision: "REJECT_AND_WRITE_OFF" })}
                      className="text-[11px] font-medium"
                    >
                      Reject &amp; Write Off
                    </ErpButton>
                  </div>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
