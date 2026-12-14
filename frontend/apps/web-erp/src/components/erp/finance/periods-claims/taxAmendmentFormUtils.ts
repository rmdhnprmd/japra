import type { ErpSegmentedOption } from "@/components/erp/shared/forms/ErpFormPrimitives";
import type { createTaxAmendment } from "@/lib/workspace/workspaceClient";

export type CreateTaxAmendmentPayload = Parameters<typeof createTaxAmendment>[0];

export type TaxAmendmentType = "PPN" | "PB1" | "PPH21" | "PPH23";

export const YEAR_MONTH_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

export interface TaxAmendmentTypeMeta {
  label: string;
  shortLabel: string;
  hint: string;
  defaultRate: number | null;
  rateLabel: string | null;
}

export const TAX_AMENDMENT_TYPE_META: Record<
  TaxAmendmentType,
  TaxAmendmentTypeMeta
> = {
  PPN: {
    label: "PPN",
    shortLabel: "PPN",
    hint: "Value Added Tax (11% standard) — e-Faktur / Coretax CSV export.",
    defaultRate: 0.11,
    rateLabel: "11%",
  },
  PB1: {
    label: "PB1 (Resto)",
    shortLabel: "PB1",
    hint: "Regional restaurant & hospitality tax (10% standard).",
    defaultRate: 0.1,
    rateLabel: "10%",
  },
  PPH21: {
    label: "PPh 21",
    shortLabel: "PPh 21",
    hint: "Employee income withholding tax (progressive tariff) — e-Bupot 21/26.",
    defaultRate: null,
    rateLabel: null,
  },
  PPH23: {
    label: "PPh 23",
    shortLabel: "PPh 23",
    hint: "Service & dividend withholding tax (2% standard) — e-Bupot Unifikasi.",
    defaultRate: 0.02,
    rateLabel: "2%",
  },
};

export const TAX_AMENDMENT_TYPE_OPTIONS: ReadonlyArray<
  ErpSegmentedOption<TaxAmendmentType>
> = [
  { value: "PPN", label: TAX_AMENDMENT_TYPE_META.PPN.label },
  { value: "PB1", label: TAX_AMENDMENT_TYPE_META.PB1.label },
  { value: "PPH21", label: TAX_AMENDMENT_TYPE_META.PPH21.label },
  { value: "PPH23", label: TAX_AMENDMENT_TYPE_META.PPH23.label },
];

export interface TaxAmendmentFormValues {
  originalPeriod: string;
  amendedPeriod: string;
  taxType: TaxAmendmentType;
  dppAmount: string;
  taxAmount: string;
  notes: string;
}

export function createInitialTaxAmendmentFormValues(): TaxAmendmentFormValues {
  return {
    originalPeriod: new Date().toISOString().slice(0, 7),
    amendedPeriod: "",
    taxType: "PPN",
    dppAmount: "",
    taxAmount: "",
    notes: "",
  };
}

export function parseNonNegativeAmount(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return parsed;
}

export function isValidYearMonth(value: string): boolean {
  return YEAR_MONTH_REGEX.test(value.trim());
}

export interface TaxAmendmentReadiness {
  completedRequired: number;
  totalRequired: number;
  isReady: boolean;
}

export function computeTaxAmendmentReadiness(
  values: TaxAmendmentFormValues,
  hasBranch: boolean,
): TaxAmendmentReadiness {
  const checks = [
    hasBranch,
    isValidYearMonth(values.originalPeriod),
    parseNonNegativeAmount(values.dppAmount) !== null,
    parseNonNegativeAmount(values.taxAmount) !== null,
  ];
  const completedRequired = checks.filter(Boolean).length;
  const trimmedAmended = values.amendedPeriod.trim();
  const amendedPeriodValid =
    !trimmedAmended || isValidYearMonth(trimmedAmended);

  return {
    completedRequired,
    totalRequired: checks.length,
    isReady: completedRequired === checks.length && amendedPeriodValid,
  };
}

export function validateTaxAmendmentForm(
  values: TaxAmendmentFormValues,
  resolvedBranchId: string | undefined,
): string | null {
  if (!isValidYearMonth(values.originalPeriod)) {
    return "Original period must use YYYY-MM format (01-12).";
  }

  const trimmedAmended = values.amendedPeriod.trim();
  if (trimmedAmended && !isValidYearMonth(trimmedAmended)) {
    return "Amended period must use YYYY-MM format (01-12).";
  }

  if (!resolvedBranchId) {
    return "Select a target branch for this Tax Amendment draft.";
  }

  const parsedDpp = parseNonNegativeAmount(values.dppAmount);
  const parsedTax = parseNonNegativeAmount(values.taxAmount);
  if (parsedDpp === null || parsedTax === null) {
    return "Enter valid non-negative DPP and Tax Amount values.";
  }

  return null;
}

export function buildCreateTaxAmendmentPayload(
  values: TaxAmendmentFormValues,
  branchId: string,
): CreateTaxAmendmentPayload {
  const trimmedAmended = values.amendedPeriod.trim();
  const trimmedNotes = values.notes.trim();

  return {
    branch_id: branchId,
    original_period_ym: values.originalPeriod.trim(),
    amended_period_ym: trimmedAmended || undefined,
    tax_type: values.taxType,
    dpp_amount: parseNonNegativeAmount(values.dppAmount) ?? 0,
    tax_amount: parseNonNegativeAmount(values.taxAmount) ?? 0,
    notes: trimmedNotes || undefined,
  };
}
