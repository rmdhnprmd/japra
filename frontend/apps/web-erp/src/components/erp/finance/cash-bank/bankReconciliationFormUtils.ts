import type { ErpSegmentedOption } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { formatIdr } from "@/lib/workspace/formatters";

export {
  parseBankStatementCsv,
  type ParsedBankStatementCsvResult,
} from "./bankStatementCsvParser";

export type StatementLineDirection = "DEBIT" | "CREDIT";

export interface StatementLineDraft {
  key: string;
  line_date: string;
  reference_no: string;
  description: string;
  amount: string;
  direction: StatementLineDirection;
}

export const STATEMENT_DIRECTION_OPTIONS: ReadonlyArray<
  ErpSegmentedOption<StatementLineDirection>
> = [
  { value: "DEBIT", label: "Debit · Outflow" },
  { value: "CREDIT", label: "Credit · Inflow" },
];

export const RECONCILIATION_VARIANCE_TOLERANCE = 0.01;

export function createInitialStatementLine(
  date: string,
  key: string,
): StatementLineDraft {
  return {
    key,
    line_date: date,
    reference_no: "",
    description: "",
    amount: "",
    direction: "DEBIT",
  };
}

export function parseStatementAmount(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

export function computeEstimatedDifference(
  bookBalance: number | null,
  endingBalance: number | null,
): number | null {
  if (
    bookBalance === null ||
    endingBalance === null ||
    !Number.isFinite(bookBalance) ||
    !Number.isFinite(endingBalance)
  ) {
    return null;
  }
  return endingBalance - bookBalance;
}

export interface StatementLinesSummary {
  debit: number;
  credit: number;
  net: number;
  validCount: number;
}

export function summarizeStatementLines(
  lines: readonly StatementLineDraft[],
): StatementLinesSummary {
  let debit = 0;
  let credit = 0;
  let validCount = 0;

  for (const line of lines) {
    const amt = parseStatementAmount(line.amount);
    const validAmount = amt !== null && amt > 0 ? amt : 0;
    if (line.direction === "DEBIT") {
      debit += validAmount;
    } else {
      credit += validAmount;
    }
    if (line.description.trim() && validAmount > 0) {
      validCount += 1;
    }
  }

  return {
    debit,
    credit,
    net: credit - debit,
    validCount,
  };
}

export interface ReconciliationReadiness {
  completedRequired: number;
  totalRequired: number;
  isReady: boolean;
}

export function evaluateReconciliationReadiness(opts: {
  accountId: string;
  parsedEndingBalance: number | null;
  lineCount: number;
  validLineCount: number;
}): ReconciliationReadiness {
  const checks = [
    Boolean(opts.accountId),
    opts.parsedEndingBalance !== null && Number.isFinite(opts.parsedEndingBalance),
    opts.lineCount > 0 && opts.validLineCount === opts.lineCount,
  ];
  const completedRequired = checks.filter(Boolean).length;
  return {
    completedRequired,
    totalRequired: checks.length,
    isReady: completedRequired === checks.length,
  };
}

export function validateBankReconciliationForm(opts: {
  accountId: string;
  parsedEndingBalance: number | null;
  lines: readonly StatementLineDraft[];
}): string | null {
  if (!opts.accountId) {
    return "Please select a Cash or Bank account.";
  }

  if (
    opts.parsedEndingBalance === null ||
    !Number.isFinite(opts.parsedEndingBalance)
  ) {
    return "Statement ending balance is required.";
  }

  const invalidLine = opts.lines.find((line) => {
    const amount = parseStatementAmount(line.amount);
    return !line.description.trim() || amount === null || amount <= 0;
  });

  if (invalidLine) {
    return "Each statement line must have a description and an amount greater than 0.";
  }

  return null;
}

export function buildCreateBankReconciliationPayload(opts: {
  branchId?: string;
  accountId: string;
  statementDate: string;
  endingBalance: number;
  notes: string;
  lines: readonly StatementLineDraft[];
}) {
  return {
    branch_id: opts.branchId,
    cash_bank_account_id: opts.accountId,
    statement_date: opts.statementDate,
    statement_ending_balance: opts.endingBalance,
    notes: opts.notes.trim() || undefined,
    lines: opts.lines.map((line) => ({
      line_date: line.line_date || opts.statementDate,
      reference_no: line.reference_no.trim() || undefined,
      description: line.description.trim(),
      amount: Number(line.amount),
      direction: line.direction,
    })),
  };
}

export function formatSignedIdr(amount: number): string {
  if (Math.abs(amount) < RECONCILIATION_VARIANCE_TOLERANCE) {
    return formatIdr(0);
  }
  const formatted = formatIdr(Math.abs(amount));
  return amount > 0 ? `+${formatted}` : `−${formatted}`;
}
