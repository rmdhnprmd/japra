import type { PosQuarantinedBatchDto, PosQuarantineDecision } from "@japra/api-contract";
import { ErpDocumentCard } from "@/components/erp/shared/documents/ErpDocumentCard";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSectionHeader } from "@/components/erp/shared/ui/ErpSectionHeader";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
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
    <section aria-labelledby="pos-quarantine-batches-heading" className="space-y-3">
      <ErpSectionHeader
        id="pos-quarantine-batches-heading"
        title="Quarantined Transaction Batches"
        meta={`${batches.length} ${batches.length === 1 ? "batch" : "batches"}`}
      />
      {batches.length === 0 ? (
        <ErpStatusBox message="No quarantined batches from lost devices or stale offline transactions (>30 days)." />
      ) : (
        <div className="space-y-3">
          {batches.map((b) => (
            <ErpDocumentCard
              key={b.id}
              documentNumber={<span className="text-ink">QRN-{b.quarantine_batch_id.slice(0, 8)}</span>}
              badges={
                <>
                  <ErpStatusBadge tone="danger" mono={false} className="px-2 text-[10.5px] font-medium">
                    {formatEnumLabel(b.reason_code)}
                  </ErpStatusBadge>
                  <ErpStatusBadge tone="neutral" mono={false} className="px-2 text-[10.5px] font-normal text-muted">
                    {formatEnumLabel(b.status)}
                  </ErpStatusBadge>
                </>
              }
              meta={
                <span className="font-mono tabular-nums">
                  {b.device?.device_name ?? "Terminal"} · {b.receipt_count}{" "}
                  {b.receipt_count === 1 ? "receipt" : "receipts"} · Total {formatIdr(b.total_amount)} ·{" "}
                  {formatDateTimeId(b.created_at)}
                </span>
              }
              headerRight={
                canReconcileQuarantine && b.status === "PENDING_REVIEW" ? (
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
                ) : null
              }
            />
          ))}
        </div>
      )}
    </section>
  );
}
