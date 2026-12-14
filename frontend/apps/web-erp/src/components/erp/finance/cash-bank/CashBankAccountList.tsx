import type { CashBankAccountDto } from "@japra/api-contract";
import { CashBankAccountRow } from "@/components/erp/finance/cash-bank/CashBankAccountRow";
import { summarizeCashBankLiquidity } from "@/components/erp/finance/cash-bank/cashBankUtils";
import { ErpLedgerGroup, ErpLedgerPanel } from "@/components/erp/shared/ui/ErpLedgerPanel";
import { formatIdr } from "@/lib/workspace/formatters";

interface CashBankAccountListProps {
  accounts: CashBankAccountDto[];
  canMutate?: boolean;
  onEditAccount?: (account: CashBankAccountDto) => void;
  onToggleAccountStatus?: (account: CashBankAccountDto) => void;
}

/**
 * Accounts ledger grouped into Bank and Cash, each with its own subtotal.
 * Balances inside a group are listed largest first.
 */
export function CashBankAccountList({
  accounts,
  canMutate = false,
  onEditAccount,
  onToggleAccountStatus,
}: CashBankAccountListProps) {
  const { bankAccounts, cashAccounts, bank, cash } = summarizeCashBankLiquidity(accounts);
  const byBalance = (list: CashBankAccountDto[]) =>
    [...list].sort((a, b) => b.balance - a.balance);

  const groups = [
    { key: "bank", label: "Bank accounts", items: bankAccounts, total: bank },
    { key: "cash", label: "Cash registers", items: cashAccounts, total: cash },
  ].filter((group) => group.items.length > 0);

  return (
    <ErpLedgerPanel>
      {groups.map((group) => (
        <ErpLedgerGroup
          key={group.key}
          id={`cash-bank-group-${group.key}`}
          label={group.label}
          count={group.items.length}
          total={formatIdr(group.total)}
        >
          {byBalance(group.items).map((account) => (
            <CashBankAccountRow
              key={account.id}
              account={account}
              canMutate={canMutate}
              onEdit={onEditAccount}
              onToggleStatus={onToggleAccountStatus}
            />
          ))}
        </ErpLedgerGroup>
      ))}
    </ErpLedgerPanel>
  );
}
