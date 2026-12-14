import type { BankReconciliationDto, CashBankAccountDto } from "@japra/api-contract";
import {
  pluralize,
  summarizeCashBankLiquidity,
  summarizeReconciliationHealth,
} from "@/components/erp/finance/cash-bank/cashBankUtils";
import { ErpLegendDot } from "@/components/erp/shared/ui/ErpLegendDot";
import { ErpProgressBar } from "@/components/erp/shared/ui/ErpProgressBar";
import { ErpSummaryStrip, type ErpSummaryFigure } from "@/components/erp/shared/ui/ErpSummaryStrip";
import { formatIdr } from "@/lib/workspace/formatters";

const BANK_COLOR = "var(--text)";
const CASH_COLOR = "var(--muted)";

interface CashBankLiquiditySummaryProps {
  accounts: CashBankAccountDto[];
  reconciliations: BankReconciliationDto[];
}

function sharePercent(part: number, total: number): string {
  if (total <= 0) return "0%";
  return `${Math.round((part / total) * 100)}%`;
}

/**
 * Headline liquidity statement for the active branch scope: total held, how it
 * splits between bank and cash, and whether any reconciliation needs review.
 */
export function CashBankLiquiditySummary({
  accounts,
  reconciliations,
}: CashBankLiquiditySummaryProps) {
  const liquidity = summarizeCashBankLiquidity(accounts);
  const health = summarizeReconciliationHealth(reconciliations);
  const canChart = liquidity.total > 0 && liquidity.bank >= 0 && liquidity.cash >= 0;

  const figures: ErpSummaryFigure[] = [
    {
      key: "bank",
      label: "Bank balances",
      value: formatIdr(liquidity.bank),
      hint: pluralize(liquidity.bankAccounts.length, "account"),
    },
    {
      key: "cash",
      label: "Cash on hand",
      value: formatIdr(liquidity.cash),
      hint: pluralize(liquidity.cashAccounts.length, "register"),
    },
    {
      key: "reconciliation",
      label: "Open reconciliations",
      value: health.openCount,
      tone: health.varianceCount > 0 ? "danger" : "default",
      hint:
        health.openCount === 0
          ? "Nothing waiting for review"
          : health.varianceCount > 0
            ? `${pluralize(health.varianceCount, "statement")} with unresolved variance`
            : "All open statements balance",
    },
  ];

  return (
    <ErpSummaryStrip
      ariaLabel="Liquidity summary"
      primary={{
        label: "Total liquidity",
        value: formatIdr(liquidity.total),
        hint: `Across ${pluralize(accounts.length, "account")} in this branch scope`,
        children: canChart ? (
          <div className="max-w-md space-y-2.5">
            <ErpProgressBar
              height="xs"
              trackTone="line"
              max={liquidity.total}
              segments={[
                { value: liquidity.bank, color: BANK_COLOR },
                { value: liquidity.cash, color: CASH_COLOR },
              ]}
            />
            <div className="flex flex-wrap gap-x-5 gap-y-1 text-[11.5px] text-muted">
              <span className="inline-flex items-center gap-1.5">
                <ErpLegendDot color={BANK_COLOR} />
                Bank <span className="tabular-nums text-ink">{sharePercent(liquidity.bank, liquidity.total)}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ErpLegendDot color={CASH_COLOR} />
                Cash <span className="tabular-nums text-ink">{sharePercent(liquidity.cash, liquidity.total)}</span>
              </span>
            </div>
          </div>
        ) : null,
      }}
      figures={figures}
    />
  );
}
