import type { FinanceLedgerLineDraft } from "@/components/erp/finance/useFinanceLedgerLines";
import type { ErpSegmentedOption } from "@/components/erp/shared/forms/ErpSegmentedControl";

export type OpeningBalanceInputMode = "manual" | "csv";

export const OPENING_BALANCE_DESCRIPTION_MAX_LENGTH = 500;
export const OPENING_BALANCE_MIN_LINES = 1;
export const OPENING_BALANCE_EQUITY_CODE = "3999";

export const OPENING_BALANCE_CSV_SAMPLE =
  "code,debit,credit,memo\n1101,5000000,0,Opening Petty Cash\n1110,25000000,0,Opening Bank BCA";

export const OPENING_BALANCE_MODE_OPTIONS: ReadonlyArray<
  ErpSegmentedOption<OpeningBalanceInputMode>
> = [
  { value: "manual", label: "Manual Lines" },
  { value: "csv", label: "Bulk CSV" },
];

export interface OpeningBalanceReadiness {
  completedRequired: number;
  totalRequired: number;
  isReady: boolean;
}

export function countOpeningBalanceCsvRows(csvContent: string): number {
  const rawLines = csvContent
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (rawLines.length === 0) return 0;

  const first = rawLines[0].toLowerCase();
  return first.startsWith("code,") || first.startsWith("coa_code,")
    ? Math.max(0, rawLines.length - 1)
    : rawLines.length;
}

interface EvaluateOpeningBalanceReadinessParams {
  mode: OpeningBalanceInputMode;
  postingDate: string;
  lines: ReadonlyArray<FinanceLedgerLineDraft>;
  csvRowCount: number;
}

export function evaluateOpeningBalanceReadiness({
  mode,
  postingDate,
  lines,
  csvRowCount,
}: EvaluateOpeningBalanceReadinessParams): OpeningBalanceReadiness {
  if (mode === "csv") {
    const totalRequired = 2;
    let completedRequired = 0;

    if (Boolean(postingDate)) {
      completedRequired += 1;
    }
    if (csvRowCount > 0) {
      completedRequired += 1;
    }

    return {
      completedRequired,
      totalRequired,
      isReady: completedRequired === totalRequired,
    };
  }

  const totalRequired = 3;
  let completedRequired = 0;

  if (Boolean(postingDate)) {
    completedRequired += 1;
  }
  if (
    lines.length >= OPENING_BALANCE_MIN_LINES &&
    lines.every((line) => Boolean(line.coa_code.trim()))
  ) {
    completedRequired += 1;
  }
  if (
    lines.length >= OPENING_BALANCE_MIN_LINES &&
    lines.every((line) => {
      const debit = Number(line.debit) || 0;
      const credit = Number(line.credit) || 0;
      return (debit > 0 && credit === 0) || (credit > 0 && debit === 0);
    })
  ) {
    completedRequired += 1;
  }

  return {
    completedRequired,
    totalRequired,
    isReady: completedRequired === totalRequired,
  };
}

interface ValidateOpeningBalanceFormParams {
  mode: OpeningBalanceInputMode;
  postingDate: string;
  lines: ReadonlyArray<FinanceLedgerLineDraft>;
  csvContent: string;
}

export function validateOpeningBalanceForm({
  mode,
  postingDate,
  lines,
  csvContent,
}: ValidateOpeningBalanceFormParams): string | null {
  if (!postingDate) {
    return "Posting date is required.";
  }

  if (mode === "csv") {
    if (!csvContent.trim() || countOpeningBalanceCsvRows(csvContent) === 0) {
      return "Paste at least one CSV row to submit.";
    }
    return null;
  }

  const preparedEntries = lines.map((line) => ({
    coa_code: line.coa_code.trim(),
    debit: Number(line.debit) || 0,
    credit: Number(line.credit) || 0,
  }));

  if (preparedEntries.some((entry) => !entry.coa_code)) {
    return "Select a COA account for every opening balance line.";
  }

  if (
    preparedEntries.some(
      (entry) =>
        entry.debit < 0 ||
        entry.credit < 0 ||
        (entry.debit <= 0 && entry.credit <= 0),
    )
  ) {
    return "Each line must have a positive debit or credit amount.";
  }

  if (preparedEntries.some((entry) => entry.debit > 0 && entry.credit > 0)) {
    return "A line cannot have both debit and credit amounts simultaneously.";
  }

  return null;
}

interface BuildSubmitOpeningBalancePayloadParams {
  mode: OpeningBalanceInputMode;
  branchId?: string;
  postingDate: string;
  description: string;
  lines: ReadonlyArray<FinanceLedgerLineDraft>;
  csvContent: string;
}

export function buildSubmitOpeningBalancePayload({
  mode,
  branchId,
  postingDate,
  description,
  lines,
  csvContent,
}: BuildSubmitOpeningBalancePayloadParams) {
  const trimmedDescription = description.trim() || undefined;

  if (mode === "csv") {
    return {
      branch_id: branchId || undefined,
      posting_date: postingDate,
      description: trimmedDescription,
      csv_content: csvContent,
    };
  }

  return {
    branch_id: branchId || undefined,
    posting_date: postingDate,
    description: trimmedDescription,
    entries: lines.map((line) => ({
      coa_code: line.coa_code.trim(),
      debit: Number(line.debit) || 0,
      credit: Number(line.credit) || 0,
      memo: line.memo.trim() || undefined,
    })),
  };
}
