import type { PayrollBatchDto, PayoutBatchItemDto } from "@japra/api-contract";
import { ErpLedgerPanel } from "@/components/erp/shared/ui/ErpLedgerPanel";
import { ErpStatusBadge, type ErpStatusBadgeTone } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";
import { pluralize } from "./payrollUtils";

interface PayrollPayoutSectionProps {
  payoutBatch: NonNullable<PayrollBatchDto["payout_batch"]>;
}

const PAYOUT_STATUS_TONES: Record<PayoutBatchItemDto["status"], ErpStatusBadgeTone> = {
  COMPLETED: "mint",
  FAILED: "danger",
  PROCESSING: "sky",
  PENDING: "surface",
};

export function PayrollPayoutSection({ payoutBatch }: PayrollPayoutSectionProps) {
  const isCompleted = payoutBatch.status === "COMPLETED";
  const isFailed = payoutBatch.status.includes("FAILED");

  return (
    <section className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h4 className="text-xs font-semibold text-ink">Payout Execution</h4>
          <span className="font-mono text-[11px] text-muted">{payoutBatch.batch_reference}</span>
        </div>
        <div className="flex items-center gap-2.5">
          <span className="text-[11px] tabular-nums text-muted">
            {pluralize(payoutBatch.total_recipients, "transfer")} ·{" "}
            <span className="font-mono font-medium text-ink">
              {formatIdr(payoutBatch.total_amount)}
            </span>
          </span>
          <ErpStatusBadge
            tone={isFailed ? "danger" : isCompleted ? "mint" : "sky"}
            mono={false}
          >
            {formatEnumLabel(payoutBatch.status)}
          </ErpStatusBadge>
        </div>
      </div>

      <ErpLedgerPanel className="bg-surface">
        <ul className="divide-y divide-line">
          {payoutBatch.items.map((pi) => (
            <li
              key={pi.id}
              className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-xs"
            >
              <div className="min-w-0">
                <p className="font-medium text-ink">{pi.account_holder_name}</p>
                <p className="mt-0.5 font-mono text-[11px] text-muted">
                  {pi.bank_code} · {pi.account_number}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-mono font-semibold tabular-nums text-ink">
                  {formatIdr(pi.amount)}
                </span>
                <ErpStatusBadge
                  tone={PAYOUT_STATUS_TONES[pi.status] ?? "surface"}
                  shape="rounded"
                  mono={false}
                >
                  {formatEnumLabel(pi.status)}
                  {pi.failure_code ? ` · ${formatEnumLabel(pi.failure_code)}` : ""}
                </ErpStatusBadge>
              </div>
            </li>
          ))}
        </ul>
      </ErpLedgerPanel>
    </section>
  );
}
