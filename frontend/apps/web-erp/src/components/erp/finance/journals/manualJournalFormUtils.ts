import type {
  FinanceLedgerLineDraft,
  FinanceLedgerTotals,
} from "@/components/erp/finance/useFinanceLedgerLines";

export const MANUAL_JOURNAL_DESCRIPTION_MAX_LENGTH = 500;
export const MANUAL_JOURNAL_MIN_LINES = 2;
export const MANUAL_JOURNAL_MIN_DISTINCT_COAS = 2;

export interface ManualJournalReadiness {
  completedRequired: number;
  totalRequired: number;
  isReady: boolean;
}

interface EvaluateManualJournalReadinessParams {
  postingDate: string;
  description: string;
  lines: ReadonlyArray<FinanceLedgerLineDraft>;
  totals: FinanceLedgerTotals;
  hasDuplicateSingleCoa: boolean;
}

export function evaluateManualJournalReadiness({
  postingDate,
  description,
  lines,
  totals,
  hasDuplicateSingleCoa,
}: EvaluateManualJournalReadinessParams): ManualJournalReadiness {
  const totalRequired = 4;
  let completedRequired = 0;

  if (Boolean(postingDate) && description.trim().length > 0) {
    completedRequired += 1;
  }
  if (
    lines.length >= MANUAL_JOURNAL_MIN_LINES &&
    lines.every((line) => Boolean(line.coa_code))
  ) {
    completedRequired += 1;
  }
  if (
    !hasDuplicateSingleCoa &&
    totals.distinctCoaCount >= MANUAL_JOURNAL_MIN_DISTINCT_COAS
  ) {
    completedRequired += 1;
  }
  if (totals.isBalanced) {
    completedRequired += 1;
  }

  return {
    completedRequired,
    totalRequired,
    isReady: completedRequired === totalRequired,
  };
}

interface ValidateManualJournalFormParams {
  description: string;
  lines: ReadonlyArray<FinanceLedgerLineDraft>;
  totals: FinanceLedgerTotals;
}

export function validateManualJournalForm({
  description,
  lines,
  totals,
}: ValidateManualJournalFormParams): string | null {
  const trimmedDesc = description.trim();
  if (!trimmedDesc) {
    return "Journal description / memo is required.";
  }

  if (lines.length < MANUAL_JOURNAL_MIN_LINES) {
    return `A manual journal requires at least ${MANUAL_JOURNAL_MIN_LINES} lines.`;
  }

  const preparedLines = lines.map((line) => ({
    coa_code: line.coa_code,
    debit: Number(line.debit) || 0,
    credit: Number(line.credit) || 0,
  }));

  if (preparedLines.some((line) => !line.coa_code)) {
    return "Please select a COA account for every journal line.";
  }

  const invalidLineAmount = preparedLines.some(
    (line) =>
      (line.debit <= 0 && line.credit <= 0) ||
      (line.debit > 0 && line.credit > 0) ||
      line.debit < 0 ||
      line.credit < 0,
  );
  if (invalidLineAmount) {
    return "Each line must have either a Debit or a Credit amount greater than 0 (not both).";
  }

  if (totals.distinctCoaCount < MANUAL_JOURNAL_MIN_DISTINCT_COAS) {
    return `Debit and Credit lines must use at least ${MANUAL_JOURNAL_MIN_DISTINCT_COAS} distinct COA accounts.`;
  }

  if (!totals.isBalanced) {
    return "Journal entry is not balanced. Total Debit must equal Total Credit.";
  }

  return null;
}

interface BuildSubmitManualJournalPayloadParams {
  branchId?: string;
  postingDate: string;
  description: string;
  lines: ReadonlyArray<FinanceLedgerLineDraft>;
  dimensions?: {
    costCenterId?: string;
    departmentId?: string;
    projectId?: string;
  };
}

export function buildSubmitManualJournalPayload({
  branchId,
  postingDate,
  description,
  lines,
  dimensions,
}: BuildSubmitManualJournalPayloadParams) {
  const trimmedDesc = description.trim();
  return {
    branch_id: branchId || undefined,
    posting_date: postingDate,
    description: trimmedDesc,
    lines: lines.map((line) => ({
      coa_code: line.coa_code,
      debit: Number(line.debit) || 0,
      credit: Number(line.credit) || 0,
      memo: line.memo.trim() || trimmedDesc,
      cost_center_id: dimensions?.costCenterId || undefined,
      department_id: dimensions?.departmentId || undefined,
      project_id: line.project_id || dimensions?.projectId || undefined,
    })),
  };
}
