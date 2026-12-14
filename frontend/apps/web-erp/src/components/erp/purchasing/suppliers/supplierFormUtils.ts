import type { SupplierDto } from "@japra/api-contract";
import type { UpdateSupplierPayload } from "@/lib/workspace/workspaceClient";

export interface SupplierFormValues {
  code: string;
  name: string;
  avatarDataUrl: string | null;
  picName: string;
  email: string;
  phone: string;
  npwp: string;
  address: string;
  termsDays: string;
  bankCode: string;
  bankAccount: string;
  bankHolder: string;
}

export const INITIAL_SUPPLIER_FORM_VALUES: SupplierFormValues = {
  code: "",
  name: "",
  avatarDataUrl: null,
  picName: "",
  email: "",
  phone: "",
  npwp: "",
  address: "",
  termsDays: "30",
  bankCode: "",
  bankAccount: "",
  bankHolder: "",
};

export function parseSupplierPaymentTermsDays(raw: string): number {
  if (raw.trim() === "") return 30;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return 30;
  return Math.max(0, Math.min(365, Math.trunc(parsed)));
}

export function hasRequiredSupplierFields(
  values: SupplierFormValues,
): boolean {
  return Boolean(
    values.code.trim() &&
      values.name.trim() &&
      values.picName.trim() &&
      values.address.trim(),
  );
}

export function hasRequiredSupplierProfileFields(
  values: SupplierFormValues,
): boolean {
  return Boolean(
    values.name.trim() && values.picName.trim() && values.address.trim(),
  );
}

export function formatSupplierBankSummary(
  values: Pick<SupplierFormValues, "bankCode" | "bankAccount">,
): string {
  const bankCode = values.bankCode.trim().toUpperCase();
  const bankAccount = values.bankAccount.trim();
  if (bankAccount) {
    return bankCode ? `${bankCode} · ${bankAccount}` : bankAccount;
  }
  if (bankCode) {
    return `${bankCode} (no account number)`;
  }
  return "Not configured";
}

export function supplierToFormValues(supplier: SupplierDto): SupplierFormValues {
  return {
    code: supplier.code,
    name: supplier.name,
    avatarDataUrl: supplier.avatar_data_url ?? null,
    picName: supplier.pic_name ?? "",
    email: supplier.contact_email ?? "",
    phone: supplier.phone_number ?? "",
    npwp: supplier.tax_id_npwp ?? "",
    address: supplier.address ?? "",
    termsDays: String(supplier.payment_terms_days ?? 30),
    bankCode: supplier.bank_code ?? "",
    bankAccount: supplier.bank_account_number ?? "",
    bankHolder: supplier.bank_account_holder ?? "",
  };
}

export function hasSupplierBankChanges(
  current: SupplierFormValues,
  supplier: SupplierDto,
): boolean {
  return (
    current.bankCode.trim().toUpperCase() !==
      (supplier.bank_code ?? "").trim().toUpperCase() ||
    current.bankAccount.trim() !==
      (supplier.bank_account_number ?? "").trim() ||
    current.bankHolder.trim() !== (supplier.bank_account_holder ?? "").trim()
  );
}

export function hasSupplierProfileChanges(
  current: SupplierFormValues,
  initial: SupplierFormValues,
): boolean {
  return (
    current.name.trim() !== initial.name.trim() ||
    current.avatarDataUrl !== initial.avatarDataUrl ||
    current.picName.trim() !== initial.picName.trim() ||
    current.email.trim() !== initial.email.trim() ||
    current.phone.trim() !== initial.phone.trim() ||
    current.npwp.trim() !== initial.npwp.trim() ||
    current.address.trim() !== initial.address.trim() ||
    parseSupplierPaymentTermsDays(current.termsDays) !==
      parseSupplierPaymentTermsDays(initial.termsDays) ||
    current.bankCode.trim().toUpperCase() !==
      initial.bankCode.trim().toUpperCase() ||
    current.bankAccount.trim() !== initial.bankAccount.trim() ||
    current.bankHolder.trim() !== initial.bankHolder.trim()
  );
}

export function buildCreateSupplierPayload(
  values: SupplierFormValues,
  branchId?: string,
) {
  return {
    branch_id: branchId || undefined,
    code: values.code.trim().toUpperCase(),
    name: values.name.trim(),
    avatar_data_url: values.avatarDataUrl || undefined,
    pic_name: values.picName.trim(),
    contact_email: values.email.trim() || undefined,
    phone_number: values.phone.trim() || undefined,
    tax_id_npwp: values.npwp.trim() || undefined,
    address: values.address.trim(),
    payment_terms_days: parseSupplierPaymentTermsDays(values.termsDays),
    bank_code: values.bankCode.trim().toUpperCase() || undefined,
    bank_account_number: values.bankAccount.trim() || undefined,
    bank_account_holder: values.bankHolder.trim() || undefined,
  };
}

export function buildUpdateSupplierPayload(
  values: SupplierFormValues,
  supplier: SupplierDto,
): UpdateSupplierPayload {
  const bankModified = hasSupplierBankChanges(values, supplier);
  const avatarChanged =
    values.avatarDataUrl !== (supplier.avatar_data_url ?? null);

  return {
    name: values.name.trim(),
    ...(avatarChanged ? { avatar_data_url: values.avatarDataUrl } : {}),
    pic_name: values.picName.trim(),
    contact_email: values.email.trim() || null,
    phone_number: values.phone.trim() || null,
    tax_id_npwp: values.npwp.trim() || null,
    address: values.address.trim(),
    payment_terms_days: parseSupplierPaymentTermsDays(values.termsDays),
    ...(bankModified
      ? {
          bank_code: values.bankCode.trim().toUpperCase() || null,
          bank_account_number: values.bankAccount.trim() || null,
          bank_account_holder: values.bankHolder.trim() || null,
        }
      : {}),
  };
}
