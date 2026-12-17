import type { PosOpnameReviewDto } from "@japra/api-contract";
import { ErpDocumentCard } from "@/components/erp/shared/documents/ErpDocumentCard";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSectionHeader } from "@/components/erp/shared/ui/ErpSectionHeader";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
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
    <section aria-labelledby="pos-opname-conflicts-heading" className="space-y-3">
      <ErpSectionHeader
        id="pos-opname-conflicts-heading"
        title="Offline Sales vs. Stock Opname Conflicts"
        meta={`${opnameReviews.length} ${opnameReviews.length === 1 ? "conflict" : "conflicts"}`}
      />
      {opnameReviews.length === 0 ? (
        <ErpStatusBox message="No offline sales conflict with Stock Opname sessions." />
      ) : (
        <div className="space-y-3">
          {opnameReviews.map((rev) => (
            <ErpDocumentCard
              key={rev.id}
              badges={
                <>
                  <p className="text-xs font-semibold text-ink">
                    {rev.opname?.opname_number ?? "OPNAME"} · {rev.product?.name ?? "Product"} (
                    {rev.product?.sku ?? ""})
                  </p>
                  <ErpStatusBadge tone="neutral" mono={false} className="px-2 text-[10.5px] font-normal text-muted">
                    {formatEnumLabel(rev.status)}
                  </ErpStatusBadge>
                </>
              }
              meta={
                <span className="font-mono tabular-nums">
                  Receipt: {rev.order?.receipt_number ?? "—"} · Qty Delta: {rev.offline_qty_delta}{" "}
                  {rev.product?.base_uom ?? ""}
                </span>
              }
              headerRight={
                canReconcileOpname && rev.status === "PENDING_REVIEW" ? (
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
                ) : null
              }
            />
          ))}
        </div>
      )}
    </section>
  );
}
