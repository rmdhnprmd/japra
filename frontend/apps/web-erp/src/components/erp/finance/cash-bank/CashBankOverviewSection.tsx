import type { BankReconciliationDto, CashBankAccountDto } from "@japra/api-contract";
import { ArrowLeftRight, Landmark, Plus, Scale } from "lucide-react";
import { BankReconciliationList } from "@/components/erp/finance/cash-bank/BankReconciliationList";
import { CashBankAccountList } from "@/components/erp/finance/cash-bank/CashBankAccountList";
import { CashBankLiquiditySummary } from "@/components/erp/finance/cash-bank/CashBankLiquiditySummary";
import { pluralize } from "@/components/erp/finance/cash-bank/cashBankUtils";
import {
  ErpButton,
  ErpLinkButton,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpEmptyState } from "@/components/erp/shared/ui/ErpEmptyState";
import { ErpRefreshButton } from "@/components/erp/shared/ui/ErpRefreshButton";
import { ErpSectionHeader } from "@/components/erp/shared/ui/ErpSectionHeader";

export const CASH_BANK_ROUTES = {
  createAccount: "/finance/cash-bank/accounts/create",
  createReconciliation: "/finance/cash-bank/reconciliations/create",
} as const;

interface CashBankOverviewSectionProps {
  accounts: CashBankAccountDto[];
  reconciliations: BankReconciliationDto[];
  canMutate: boolean;
  refreshing: boolean;
  onRefresh: () => void;
  onOpenTransferModal?: () => void;
  onEditAccount?: (account: CashBankAccountDto) => void;
  onToggleAccountStatus?: (account: CashBankAccountDto) => void;
}

export function CashBankOverviewSection({
  accounts,
  reconciliations,
  canMutate,
  refreshing,
  onRefresh,
  onOpenTransferModal,
  onEditAccount,
  onToggleAccountStatus,
}: CashBankOverviewSectionProps) {
  const activeAccounts = accounts.filter((a) => a.is_active !== false);
  const canTransfer = Boolean(canMutate && onOpenTransferModal && activeAccounts.length >= 2);
  if (accounts.length === 0 && reconciliations.length === 0) {
    return (
      <ErpEmptyState
        icon={Landmark}
        title="No Cash or Bank accounts yet"
        description="Add a Cash register or Bank account for this branch to track balances here, then import statements to reconcile them against the ledger."
        actions={
          <div className="flex items-center gap-2">
            <ErpRefreshButton
              refreshing={refreshing}
              onClick={onRefresh}
              size="sm"
              ariaLabel="Refresh Cash & Bank"
            />
            {canMutate ? (
              <ErpLinkButton href={CASH_BANK_ROUTES.createAccount}>
                <Plus className="size-3.5" aria-hidden />
                <span>Add account</span>
              </ErpLinkButton>
            ) : null}
          </div>
        }
      />
    );
  }

  return (
    <div className="space-y-10">
      <CashBankLiquiditySummary accounts={accounts} reconciliations={reconciliations} />

      <section className="space-y-4" aria-labelledby="cash-bank-accounts-heading">
        <ErpSectionHeader
          id="cash-bank-accounts-heading"
          title="Accounts"
          description="Book balances per Cash register and Bank account, from the general ledger."
          meta={pluralize(accounts.length, "account")}
          actions={
            <div className="flex flex-nowrap items-center gap-2">
              <ErpRefreshButton
                refreshing={refreshing}
                onClick={onRefresh}
                size="sm"
                ariaLabel="Refresh Cash & Bank"
              />
              {canMutate && accounts.length > 0 ? (
                <>
                  {canTransfer ? (
                    <ErpButton
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="whitespace-nowrap"
                      onClick={onOpenTransferModal}
                    >
                      <ArrowLeftRight className="size-3.5" aria-hidden />
                      <span>Internal Transfer</span>
                    </ErpButton>
                  ) : null}
                  <ErpLinkButton
                    href={CASH_BANK_ROUTES.createAccount}
                    variant="secondary"
                    className="whitespace-nowrap"
                  >
                    <Plus className="size-3.5" aria-hidden />
                    <span>Account</span>
                  </ErpLinkButton>
                </>
              ) : null}
            </div>
          }
        />
        {accounts.length === 0 ? (
          <ErpEmptyState
            icon={Landmark}
            title="No accounts in this branch scope"
            description="Reconciliations exist for another scope. Add an account here to start tracking its balance."
            actions={
              canMutate ? (
                <ErpLinkButton href={CASH_BANK_ROUTES.createAccount} variant="secondary">
                  <Plus className="size-3.5" aria-hidden />
                  <span>Add account</span>
                </ErpLinkButton>
              ) : undefined
            }
          />
        ) : (
          <CashBankAccountList
            accounts={accounts}
            canMutate={canMutate}
            onEditAccount={onEditAccount}
            onToggleAccountStatus={onToggleAccountStatus}
          />
        )}
      </section>

      <section className="space-y-4" aria-labelledby="bank-reconciliations-heading">
        <ErpSectionHeader
          id="bank-reconciliations-heading"
          title="Bank reconciliations"
          description="Statement balances matched against the book, line by line."
          meta={pluralize(reconciliations.length, "statement")}
          actions={
            canMutate && reconciliations.length > 0 ? (
              <ErpLinkButton href={CASH_BANK_ROUTES.createReconciliation}>
                <Scale className="size-3.5" aria-hidden />
                <span>Start Reconciliation</span>
              </ErpLinkButton>
            ) : undefined
          }
        />
        {reconciliations.length === 0 ? (
          <ErpEmptyState
            icon={Scale}
            title="No reconciliations yet"
            description="Start one from a bank statement: enter its ending balance, import the lines, and match them to journal entries."
            actions={
              canMutate ? (
                <ErpLinkButton href={CASH_BANK_ROUTES.createReconciliation} variant="secondary">
                  <Scale className="size-3.5" aria-hidden />
                  <span>Start Reconciliation</span>
                </ErpLinkButton>
              ) : undefined
            }
          />
        ) : (
          <BankReconciliationList reconciliations={reconciliations} />
        )}
      </section>
    </div>
  );
}
