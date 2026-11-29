export interface CustomerFormValues {
  code: string;
  name: string;
  email: string;
  phone: string;
  npwp: string;
  address: string;
  termsDays: string;
  creditLimit: string;
}

export const INITIAL_CUSTOMER_FORM_VALUES: CustomerFormValues = {
  code: "",
  name: "",
  email: "",
  phone: "",
  npwp: "",
  address: "",
  termsDays: "30",
  creditLimit: "25000000",
};

export function parsePaymentTermsDays(raw: string): number {
  if (raw.trim() === "") return 30;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return 30;
  return Math.max(0, Math.min(365, Math.trunc(parsed)));
}

export function parseCreditLimit(raw: string): number {
  if (raw.trim() === "") return 0;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return 0;
  return Math.max(0, parsed);
}

export function buildCreateCustomerPayload(
  values: CustomerFormValues,
  branchId?: string,
) {
  return {
    branch_id: branchId || undefined,
    code: values.code.trim(),
    name: values.name.trim(),
    contact_email: values.email.trim() || null,
    phone_number: values.phone.trim() || null,
    tax_id_npwp: values.npwp.trim() || null,
    payment_terms_days: parsePaymentTermsDays(values.termsDays),
    credit_limit: parseCreditLimit(values.creditLimit),
    address: values.address.trim() || null,
  };
}
