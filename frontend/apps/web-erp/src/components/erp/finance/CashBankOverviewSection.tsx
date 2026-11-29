import type { BankReconciliationDto, CashBankAccountDto } from "@japra/api-contract";
import { ErpButton } from "@/components/erp/shared/ErpFormPrimitives";
import { ErpStatCard } from "@/components/erp/shared/ErpStatCard";
import { ErpStatusBadge, type ErpStatusBadgeTone } from "@/components/erp/shared/ErpStatusBadge";
import { formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";

const REC_STATUS_TONES: Record<string, ErpStatusBadgeTone> = {
  RECONCILED: "mint",
  DRAFT: "warning",
  PENDING_ADJUSTMENT_APPROVAL: "sky",
};

interface CashBankOverviewSectionProps {
  accounts: CashBankAccountDto[];
  reconciliations: BankReconciliationDto[];
  canMutate: boolean;
  submitting: boolean;
  onCompleteMatch: (rec: BankReconciliationDto) => Promise<void>;
}

export function CashBankOverviewSection({
  accounts,
  reconciliations,
  canMutate,
  submitting,
  onCompleteMatch,
}: CashBankOverviewSectionProps) {
  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {accounts.map((a) => (
          <ErpStatCard
            key={a.id}
            label={`${formatEnumLabel(a.account_type)} · COA ${a.coa_code}`}
            value={
              <>
                <p className="text-sm font-semibold text-ink">{a.name}</p>
                <p className="mt-2 font-mono text-lg font-bold text-accent">
                  {formatIdr(a.balance)}
                </p>
              </>
            }
            footer={a.branch_name}
            className="p-5"
          />
        ))}
      </div>

      <div className="space-y-3">
        {reconciliations.map((rec) => (
          <div
            key={rec.id}
            className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-surface p-5 text-xs"
          >
            <div className="space-y-1.5">
              <p className="font-mono font-semibold text-accent">
                {rec.reconciliation_number} · {rec.account_name}
              </p>
              <p className="text-muted">
                Statement: {formatIdr(rec.statement_ending_balance)} vs Book:{" "}
                {formatIdr(rec.book_balance_snapshot)} · Diff:{" "}
                {formatIdr(rec.difference_amount)}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <ErpStatusBadge
                tone={REC_STATUS_TONES[rec.status] ?? "surface"}
                mono={false}
              >
                {formatEnumLabel(rec.status)}
              </ErpStatusBadge>
              {canMutate && rec.status === "DRAFT" ? (
                <ErpButton
                  size="sm"
                  disabled={submitting}
                  onClick={() => void onCompleteMatch(rec)}
                >
                  {Math.abs(rec.difference_amount) >= 0.01 ? "Match & Escalate Adj" : "Reconcile"}
                </ErpButton>
              ) : null}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
