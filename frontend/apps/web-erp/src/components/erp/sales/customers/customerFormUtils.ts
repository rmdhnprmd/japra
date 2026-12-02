import type { CustomerDto } from "@japra/api-contract";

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

export function customerToFormValues(customer: CustomerDto): CustomerFormValues {
  return {
    code: customer.code,
    name: customer.name,
    email: customer.contact_email ?? "",
    phone: customer.phone_number ?? "",
    npwp: customer.tax_id_npwp ?? "",
    address: customer.address ?? "",
    termsDays: String(customer.payment_terms_days ?? 30),
    creditLimit: String(customer.credit_limit ?? 0),
  };
}

export function buildUpdateCustomerProfilePayload(values: CustomerFormValues) {
  return {
    name: values.name.trim(),
    contact_email: values.email.trim() || null,
    phone_number: values.phone.trim() || null,
    tax_id_npwp: values.npwp.trim() || null,
    payment_terms_days: parsePaymentTermsDays(values.termsDays),
    address: values.address.trim() || null,
  };
}
