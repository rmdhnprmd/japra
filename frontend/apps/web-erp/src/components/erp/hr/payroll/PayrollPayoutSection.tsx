import type { PayrollBatchDto } from "@japra/api-contract";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";

interface PayrollPayoutSectionProps {
  payoutBatch: NonNullable<PayrollBatchDto["payout_batch"]>;
}

export function PayrollPayoutSection({ payoutBatch }: PayrollPayoutSectionProps) {
  return (
    <div className="mt-4 rounded-xl border border-line p-4 text-xs">
      <p className="font-semibold text-ink">
        Payout Batch {payoutBatch.batch_reference} · {formatEnumLabel(payoutBatch.status)}
      </p>
      <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
        {payoutBatch.items.map((pi) => (
          <div key={pi.id} className="flex items-center justify-between rounded-lg bg-surface-2 px-3 py-1.5">
            <div>
              <p className="font-medium text-ink">{pi.account_holder_name}</p>
              <p className="font-mono text-[10.5px] text-muted">
                {pi.bank_code} {pi.account_number}
              </p>
            </div>
            <div className="text-right">
              <p className="font-mono font-semibold text-ink">{formatIdr(pi.amount)}</p>
              <ErpStatusBadge
                tone={pi.status === "FAILED" ? "danger" : "mint"}
                shape="rounded"
                mono={false}
                className="mt-0.5 px-1.5 py-0 text-[10px] font-medium"
              >
                {formatEnumLabel(pi.status)}
                {pi.failure_code ? ` · ${formatEnumLabel(pi.failure_code)}` : ""}
              </ErpStatusBadge>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
