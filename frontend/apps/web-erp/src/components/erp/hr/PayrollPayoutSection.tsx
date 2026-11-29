import type { PayrollBatchDto } from "@japra/api-contract";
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
              <p className={`text-[10.5px] font-medium ${pi.status === "FAILED" ? "text-danger" : "text-positive"}`}>
                {formatEnumLabel(pi.status)}
                {pi.failure_code ? ` · ${formatEnumLabel(pi.failure_code)}` : ""}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
