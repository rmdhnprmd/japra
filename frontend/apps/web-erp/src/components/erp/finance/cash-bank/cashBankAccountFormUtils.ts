import type { ErpSegmentedOption } from "@/components/erp/shared/forms/ErpFormPrimitives";

export type CashBankAccountType = "BANK" | "CASH" | "XENDIT_CLEARING";

export interface CashBankAccountFormValues {
  name: string;
  accountType: CashBankAccountType;
  currencyCode: string;
  bankName: string;
  accountNumber: string;
  openingBalance: string;
  coaCode: string;
}

export const INITIAL_CASH_BANK_ACCOUNT_FORM_VALUES: CashBankAccountFormValues = {
  name: "",
  accountType: "BANK",
  currencyCode: "IDR",
  bankName: "",
  accountNumber: "",
  openingBalance: "0",
  coaCode: "",
};

export const CASH_BANK_ACCOUNT_TYPE_OPTIONS: ReadonlyArray<
  ErpSegmentedOption<CashBankAccountType>
> = [
  { value: "BANK", label: "Bank Account" },
  { value: "CASH", label: "Cash Register" },
  { value: "XENDIT_CLEARING", label: "Xendit Clearing" },
];

export interface CashBankAccountTypeMeta {
  label: string;
  hint: string;
  namePlaceholder: string;
  showsInstitution: boolean;
  institutionSectionTitle: string;
  institutionSectionDescription: string;
  bankLabel: string;
  bankPlaceholder: string;
  accountNumberLabel: string;
  accountNumberPlaceholder: string;
}

export const CASH_BANK_ACCOUNT_TYPE_META: Record<
  CashBankAccountType,
  CashBankAccountTypeMeta
> = {
  BANK: {
    label: "Bank Account",
    hint: "Commercial bank account used for wire disbursements, customer transfers, and statement reconciliation.",
    namePlaceholder: "e.g., BCA Branch Operational",
    showsInstitution: true,
    institutionSectionTitle: "Bank Institution Details",
    institutionSectionDescription:
      "Optional bank institution and account number shown on payment slips and bank reconciliations.",
    bankLabel: "Bank Institution",
    bankPlaceholder: "e.g., Bank Central Asia (optional)",
    accountNumberLabel: "Account Number",
    accountNumberPlaceholder: "e.g., 1234567890 (optional)",
  },
  CASH: {
    label: "Cash Register",
    hint: "Physical branch cash drawer or petty cash float tracked directly on the ledger.",
    namePlaceholder: "e.g., Front Desk Petty Cash",
    showsInstitution: false,
    institutionSectionTitle: "Institution Details",
    institutionSectionDescription: "",
    bankLabel: "Institution",
    bankPlaceholder: "",
    accountNumberLabel: "Account Number",
    accountNumberPlaceholder: "",
  },
  XENDIT_CLEARING: {
    label: "Xendit Clearing",
    hint: "Digital payment gateway clearing account holding unsettled virtual account and QRIS settlements.",
    namePlaceholder: "e.g., Xendit Main Clearing",
    showsInstitution: true,
    institutionSectionTitle: "Clearing Provider Details",
    institutionSectionDescription:
      "Optional gateway provider and merchant clearing reference used for settlement matching.",
    bankLabel: "Clearing Provider",
    bankPlaceholder: "e.g., Xendit Indonesia (optional)",
    accountNumberLabel: "Clearing Reference",
    accountNumberPlaceholder: "e.g., XND-CLR-01 (optional)",
  },
};

export function parseOpeningBalance(raw: string): number {
  const trimmed = raw.trim();
  if (!trimmed) return 0;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function validateCashBankAccountForm(
  values: CashBankAccountFormValues,
  opts: {
    isAllBranchesScope: boolean;
    hasActiveBranches: boolean;
    effectiveBranchId: string;
  },
): string | null {
  if (opts.isAllBranchesScope && opts.hasActiveBranches && !opts.effectiveBranchId) {
    return "Please select a target branch.";
  }

  if (!values.name.trim()) {
    return "Account name is required.";
  }

  const rawBalance = values.openingBalance.trim();
  const parsedBalance = rawBalance === "" ? 0 : Number(rawBalance);
  if (!Number.isFinite(parsedBalance) || parsedBalance < 0) {
    return "Opening balance cannot be negative.";
  }

  return null;
}

export function buildCreateCashBankAccountPayload(
  values: CashBankAccountFormValues,
  effectiveBranchId: string,
) {
  const { showsInstitution } = CASH_BANK_ACCOUNT_TYPE_META[values.accountType];
  return {
    branch_id: effectiveBranchId || undefined,
    name: values.name.trim(),
    account_type: values.accountType,
    currency_code: values.currencyCode || "IDR",
    bank_name: showsInstitution ? values.bankName.trim() || undefined : undefined,
    account_number: showsInstitution
      ? values.accountNumber.trim() || undefined
      : undefined,
    coa_code: values.coaCode.trim() || undefined,
    opening_balance: parseOpeningBalance(values.openingBalance),
  };
}
