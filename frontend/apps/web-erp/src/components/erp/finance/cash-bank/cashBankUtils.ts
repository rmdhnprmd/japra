import type { BankReconciliationDto, CashBankAccountDto } from "@japra/api-contract";

const VARIANCE_TOLERANCE = 0.01;

const OPEN_RECONCILIATION_STATUSES: ReadonlySet<BankReconciliationDto["status"]> = new Set([
  "DRAFT",
  "IN_PROGRESS",
  "PENDING_APPROVAL",
]);

export interface CashBankLiquidity {
  total: number;
  cash: number;
  bank: number;
  cashAccounts: CashBankAccountDto[];
  bankAccounts: CashBankAccountDto[];
}

/** Splits accounts by type and totals each side for the liquidity summary. */
export function summarizeCashBankLiquidity(accounts: CashBankAccountDto[]): CashBankLiquidity {
  const cashAccounts = accounts.filter((a) => a.account_type === "CASH");
  const bankAccounts = accounts.filter((a) => a.account_type === "BANK");
  const sum = (list: CashBankAccountDto[]) => list.reduce((acc, a) => acc + a.balance, 0);
  const cash = sum(cashAccounts);
  const bank = sum(bankAccounts);
  return { total: cash + bank, cash, bank, cashAccounts, bankAccounts };
}

export interface ReconciliationMeta {
  lineCount: number;
  matchedCount: number;
  hasVariance: boolean;
  isOpen: boolean;
  detailHref: string;
}

/** Derived display facts shared by the reconciliation table row and mobile card. */
export function getReconciliationMeta(rec: BankReconciliationDto): ReconciliationMeta {
  return {
    lineCount: rec.lines.length,
    matchedCount: rec.lines.filter((line) => line.is_matched).length,
    hasVariance: Math.abs(rec.difference_amount) >= VARIANCE_TOLERANCE,
    isOpen: OPEN_RECONCILIATION_STATUSES.has(rec.status),
    detailHref: `/finance/cash-bank/reconciliations/${rec.id}`,
  };
}

export interface ReconciliationHealth {
  openCount: number;
  varianceCount: number;
}

export function summarizeReconciliationHealth(
  reconciliations: BankReconciliationDto[],
): ReconciliationHealth {
  return reconciliations.reduce<ReconciliationHealth>(
    (acc, rec) => {
      const meta = getReconciliationMeta(rec);
      if (!meta.isOpen) return acc;
      return {
        openCount: acc.openCount + 1,
        varianceCount: acc.varianceCount + (meta.hasVariance ? 1 : 0),
      };
    },
    { openCount: 0, varianceCount: 0 },
  );
}

/** Shows only the last four digits of a bank account number. */
export function maskAccountNumber(value: string | null | undefined): string | null {
  const digits = value?.replace(/\s+/g, "") ?? "";
  if (!digits) return null;
  return digits.length <= 4 ? digits : `•••• ${digits.slice(-4)}`;
}

export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}
