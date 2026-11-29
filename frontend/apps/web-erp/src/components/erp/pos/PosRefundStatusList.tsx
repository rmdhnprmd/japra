import type { PosRefundDto } from "@japra/api-contract";
import { ErpStatusBadge } from "@/components/erp/shared/ErpStatusBadge";
import { formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";

interface PosRefundStatusListProps {
  refunds: PosRefundDto[];
}

/**
 * Displays submitted cross-shift POS refund requests and their approval status.
 */
export function PosRefundStatusList({ refunds }: PosRefundStatusListProps) {
  if (refunds.length === 0) return null;

  return (
    <section className="space-y-2">
      <h3 className="font-display text-sm font-semibold text-ink">
        Refund Request Status ({refunds.length})
      </h3>
      <div className="divide-y divide-line rounded-2xl border border-line bg-surface">
        {refunds.map((r) => (
          <div
            key={r.id}
            className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs"
          >
            <div>
              <span className="font-mono font-semibold text-ink">{r.refund_number}</span>
              <span className="ml-2 text-muted">
                Receipt {r.order?.receipt_number ?? "—"} ·{" "}
                {formatEnumLabel(r.stock_condition)} · {formatEnumLabel(r.refund_method)}
              </span>
            </div>
            <div className="flex items-center gap-3">
              <span className="font-mono font-semibold tabular-nums">
                {formatIdr(r.refund_amount)}
              </span>
              <ErpStatusBadge mono={false} className="px-2 text-[10.5px] font-medium">
                {formatEnumLabel(r.status)}
              </ErpStatusBadge>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
