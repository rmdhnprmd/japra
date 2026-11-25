import type { BankReconciliationDto, CashBankAccountDto } from "@japra/api-contract";
import { formatIdr } from "@/lib/workspace/formatters";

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
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {accounts.map((a) => (
          <div key={a.id} className="rounded-2xl border border-line bg-surface p-4">
            <p className="font-mono text-[10.5px] text-muted">
              {a.account_type} · COA {a.coa_code}
            </p>
            <p className="mt-1 text-sm font-semibold text-ink">{a.name}</p>
            <p className="mt-1 font-mono text-lg font-bold text-accent">{formatIdr(a.balance)}</p>
            <p className="mt-1 text-[11px] text-muted">{a.branch_name}</p>
          </div>
        ))}
      </div>

      <div className="space-y-2">
        {reconciliations.map((rec) => (
          <div
            key={rec.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-4 text-xs"
          >
            <div>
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
              <span className="rounded-full border border-line bg-bg px-2.5 py-0.5 font-mono text-[10px] font-semibold text-ink">
                {rec.status}
              </span>
              {canMutate && rec.status === "DRAFT" ? (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void onCompleteMatch(rec)}
                  className="rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-accent-ink"
                >
                  {Math.abs(rec.difference_amount) >= 0.01 ? "Match & Escalate Adj" : "Reconcile"}
                </button>
              ) : null}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
