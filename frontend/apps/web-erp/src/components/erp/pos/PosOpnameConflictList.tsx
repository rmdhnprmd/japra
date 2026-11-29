import type { PosOpnameReviewDto } from "@japra/api-contract";
import { ErpButton } from "@/components/erp/shared/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ErpStatusBadge";
import { ErpStatusBox } from "@/components/erp/shared/ErpStatusBox";
import { formatEnumLabel } from "@/lib/workspace/formatters";

interface PosOpnameConflictListProps {
  opnameReviews: PosOpnameReviewDto[];
  canReconcileOpname: boolean;
  submitting: boolean;
  onResolveOpnameReview: (
    reviewId: string,
    payload: { decision: "ACCEPTED_NET_ZERO" | "ADJUSTMENT_POSTED"; notes?: string },
  ) => Promise<boolean>;
}

/**
 * Lists offline POS sales colliding with stock opname counts and resolution actions.
 */
export function PosOpnameConflictList({
  opnameReviews,
  canReconcileOpname,
  submitting,
  onResolveOpnameReview,
}: PosOpnameConflictListProps) {
  return (
    <section className="space-y-3">
      <h2 className="font-display text-sm font-semibold text-ink">
        Offline Sales vs. Stock Opname Conflicts ({opnameReviews.length})
      </h2>
      {opnameReviews.length === 0 ? (
        <ErpStatusBox message="No offline sales conflict with Stock Opname sessions." />
      ) : (
        <div className="space-y-3">
          {opnameReviews.map((rev) => (
            <div
              key={rev.id}
              className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-surface p-5"
            >
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-xs font-semibold text-ink">
                    {rev.opname?.opname_number ?? "OPNAME"} · {rev.product?.name ?? "Product"} (
                    {rev.product?.sku ?? ""})
                  </p>
                  <ErpStatusBadge tone="neutral" mono={false} className="px-2 text-[10.5px] font-normal text-muted">
                    {formatEnumLabel(rev.status)}
                  </ErpStatusBadge>
                </div>
                <p className="font-mono text-[11px] text-muted tabular-nums">
                  Receipt: {rev.order?.receipt_number ?? "—"} · Qty Delta: {rev.offline_qty_delta}{" "}
                  {rev.product?.base_uom ?? ""}
                </p>
              </div>

              {canReconcileOpname && rev.status === "PENDING_REVIEW" ? (
                <div className="flex flex-wrap gap-2">
                  <ErpButton
                    variant="secondary"
                    size="sm"
                    disabled={submitting}
                    onClick={() =>
                      void onResolveOpnameReview(rev.id, { decision: "ACCEPTED_NET_ZERO" })
                    }
                    className="text-[11px]"
                  >
                    Accept (Net Zero)
                  </ErpButton>
                  <ErpButton
                    size="sm"
                    disabled={submitting}
                    onClick={() =>
                      void onResolveOpnameReview(rev.id, { decision: "ADJUSTMENT_POSTED" })
                    }
                    className="text-[11px]"
                  >
                    Post Shrinkage Journal
                  </ErpButton>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
