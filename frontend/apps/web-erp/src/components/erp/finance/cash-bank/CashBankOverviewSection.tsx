import type { BankReconciliationDto, CashBankAccountDto } from "@japra/api-contract";
import { BankReconciliationCard } from "@/components/erp/finance/cash-bank/BankReconciliationCard";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { ErpStatCard } from "@/components/erp/shared/ui/ErpStatCard";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
import { formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";

interface CashBankOverviewSectionProps {
  accounts: CashBankAccountDto[];
  reconciliations: BankReconciliationDto[];
}

export function CashBankOverviewSection({
  accounts,
  reconciliations,
}: CashBankOverviewSectionProps) {
  if (accounts.length === 0 && reconciliations.length === 0) {
    return (
      <ErpCallout tone="neutral" size="md">
        No Cash registers, Bank accounts, or Bank Reconciliations are configured in the active
        branch scope yet.
      </ErpCallout>
    );
  }

  return (
    <div className="space-y-6">
      <section className="space-y-3" aria-labelledby="cash-bank-accounts-heading">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="cash-bank-accounts-heading" className="text-sm font-semibold text-ink">
            Cash &amp; Bank Accounts
          </h2>
          <span className="font-mono text-[11px] text-muted">
            {accounts.length} {accounts.length === 1 ? "account" : "accounts"}
          </span>
        </div>

        {accounts.length === 0 ? (
          <ErpStatusBox message="No Cash or Bank accounts configured in this branch scope." />
        ) : (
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
        )}
      </section>

      <section className="space-y-3" aria-labelledby="bank-reconciliations-heading">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="bank-reconciliations-heading" className="text-sm font-semibold text-ink">
            Bank Reconciliations
          </h2>
          <span className="font-mono text-[11px] text-muted">
            {reconciliations.length}{" "}
            {reconciliations.length === 1 ? "reconciliation" : "reconciliations"}
          </span>
        </div>

        {reconciliations.length === 0 ? (
          <ErpStatusBox message="No Bank Reconciliations recorded in this branch scope yet." />
        ) : (
          <div className="space-y-3">
            {reconciliations.map((rec) => (
              <BankReconciliationCard key={rec.id} reconciliation={rec} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
