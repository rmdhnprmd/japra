import type { PosRefundDto } from "@japra/api-contract";
import { ErpFormSectionCard } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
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
    <ErpFormSectionCard
      title={`Refund Request Status (${refunds.length})`}
      titleAs="h3"
      titleClassName="font-display text-sm font-semibold"
      headerClassName="px-4 py-3"
      className="overflow-hidden p-0"
    >
      <div className="divide-y divide-line">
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
    </ErpFormSectionCard>
  );
}
