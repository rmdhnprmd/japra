import type {
  ApPaymentDetailDto,
  ApPaymentDto,
  ApPaymentSupplierContextDto,
  ApPaymentType,
  ApplySupplierCreditResultDto,
  PaginationMetaDto,
  SupplierCreditLedgerDto,
} from "@japra/api-contract";
import { apiRequest, type ApiResponse } from "@/lib/apiClient";
import {
  buildQueryString,
  downloadAttachmentBlobFile,
  downloadCsvBlobFile,
  downloadPdfBlobFile,
  fetchPdfBlob,
  postFormData,
  postJson,
  type PdfBlobResult,
} from "../helpers";

export interface ApPaymentAllocationPayload {
  supplier_bill_id: string;
  amount: number;
}

export interface CreateApPaymentPayload {
  branch_id?: string;
  supplier_id: string;
  cash_bank_account_id: string;
  payment_type: ApPaymentType;
  payment_date: string;
  paid_amount: number;
  pph_tax_mapping_id?: string | null;
  pph_tax_category?: "PPH_23" | "PPH_4_2" | "PPH_22" | null;
  pph_tax_object_code?: string | null;
  pph_tax_rate?: number | null;
  pph_dpp_amount?: number | null;
  pph_withheld_amount?: number | null;
  pph_certificate_number?: string | null;
  pph_certificate_date?: string | null;
  currency_code?: string;
  exchange_rate?: number;
  purchase_order_id?: string | null;
  transfer_reference?: string | null;
  notes?: string | null;
  allow_overpayment?: boolean;
  allocations?: ApPaymentAllocationPayload[];
  payment_proof?: File | null;
}

export interface FetchApPaymentsParams {
  branch_id?: string | null;
  payment_type?: string | null;
  unallocated_only?: boolean;
  supplier_id?: string | null;
  q?: string | null;
  page?: number | null;
  per_page?: number | null;
  sort?: string | null;
  dir?: "asc" | "desc" | null;
}

export interface ApplySupplierCreditPayload {
  branch_id?: string;
  amount: number;
  application_date?: string;
  notes?: string | null;
}

function buildListQs(params: FetchApPaymentsParams): string {
  return buildQueryString({
    branch_id: params.branch_id,
    payment_type:
      params.payment_type && params.payment_type !== "ALL"
        ? params.payment_type
        : undefined,
    unallocated_only: params.unallocated_only ? "1" : undefined,
    supplier_id: params.supplier_id,
    q: params.q?.trim() || undefined,
    page: params.page,
    per_page: params.per_page,
    sort: params.sort,
    dir: params.sort ? params.dir : undefined,
  });
}

export function fetchApPayments(params: FetchApPaymentsParams = {}) {
  return apiRequest<{
    data: ApPaymentDto[];
    pagination?: PaginationMetaDto;
    type_counts?: Record<string, number>;
    unallocated_count?: number;
  }>(`/api/purchasing/payments${buildListQs(params)}`, { method: "GET" });
}

export function downloadApPaymentsCsv(
  params: Omit<FetchApPaymentsParams, "page" | "per_page"> = {},
): Promise<{ ok: boolean; error?: string }> {
  return downloadCsvBlobFile(
    `/api/purchasing/payments/export${buildListQs(params)}`,
    "ap-payments.csv",
    "Failed to export AP Payments CSV.",
  );
}

export function fetchApPaymentSupplierContext(
  supplierId: string,
  branchId?: string | null,
): Promise<ApiResponse<{ data: ApPaymentSupplierContextDto }>> {
  const qs = buildQueryString({ supplier_id: supplierId, branch_id: branchId });
  return apiRequest<{ data: ApPaymentSupplierContextDto }>(
    `/api/purchasing/payments/supplier-context${qs}`,
    { method: "GET" },
  );
}

export function fetchApPaymentDetail(
  paymentId: string,
): Promise<ApiResponse<{ data: ApPaymentDetailDto }>> {
  return apiRequest<{ data: ApPaymentDetailDto }>(`/api/purchasing/payments/${paymentId}`, {
    method: "GET",
  });
}

export function createApPayment(
  payload: CreateApPaymentPayload,
): Promise<ApiResponse<{ data: ApPaymentDetailDto }>> {
  if (!payload.payment_proof) {
    return postJson<{ data: ApPaymentDetailDto }>("/api/purchasing/payments", {
      branch_id: payload.branch_id,
      supplier_id: payload.supplier_id,
      cash_bank_account_id: payload.cash_bank_account_id,
      payment_type: payload.payment_type,
      payment_date: payload.payment_date,
      paid_amount: payload.paid_amount,
      pph_tax_mapping_id: payload.pph_tax_mapping_id || undefined,
      pph_tax_category: payload.pph_tax_category || undefined,
      pph_tax_object_code: payload.pph_tax_object_code || undefined,
      pph_tax_rate: payload.pph_tax_rate ?? undefined,
      pph_dpp_amount: payload.pph_dpp_amount ?? undefined,
      pph_withheld_amount: payload.pph_withheld_amount ?? undefined,
      pph_certificate_number: payload.pph_certificate_number || undefined,
      pph_certificate_date: payload.pph_certificate_date || undefined,
      currency_code: payload.currency_code,
      exchange_rate: payload.exchange_rate,
      purchase_order_id: payload.purchase_order_id || undefined,
      transfer_reference: payload.transfer_reference?.trim() || undefined,
      notes: payload.notes?.trim() || undefined,
      allow_overpayment: Boolean(payload.allow_overpayment),
      allocations: payload.allocations ?? [],
    });
  }

  const form = new FormData();
  if (payload.branch_id) form.append("branch_id", payload.branch_id);
  form.append("supplier_id", payload.supplier_id);
  form.append("cash_bank_account_id", payload.cash_bank_account_id);
  form.append("payment_type", payload.payment_type);
  form.append("payment_date", payload.payment_date);
  form.append("paid_amount", String(payload.paid_amount));
  if (payload.pph_tax_mapping_id) form.append("pph_tax_mapping_id", payload.pph_tax_mapping_id);
  if (payload.pph_tax_category) form.append("pph_tax_category", payload.pph_tax_category);
  if (payload.pph_tax_object_code) form.append("pph_tax_object_code", payload.pph_tax_object_code);
  if (payload.pph_tax_rate !== undefined && payload.pph_tax_rate !== null) {
    form.append("pph_tax_rate", String(payload.pph_tax_rate));
  }
  if (payload.pph_dpp_amount !== undefined && payload.pph_dpp_amount !== null) {
    form.append("pph_dpp_amount", String(payload.pph_dpp_amount));
  }
  if (payload.pph_withheld_amount !== undefined && payload.pph_withheld_amount !== null) {
    form.append("pph_withheld_amount", String(payload.pph_withheld_amount));
  }
  if (payload.pph_certificate_number) form.append("pph_certificate_number", payload.pph_certificate_number);
  if (payload.pph_certificate_date) form.append("pph_certificate_date", payload.pph_certificate_date);
  if (payload.currency_code) form.append("currency_code", payload.currency_code);
  if (payload.exchange_rate !== undefined) form.append("exchange_rate", String(payload.exchange_rate));
  if (payload.purchase_order_id) form.append("purchase_order_id", payload.purchase_order_id);
  if (payload.transfer_reference?.trim()) form.append("transfer_reference", payload.transfer_reference.trim());
  if (payload.notes?.trim()) form.append("notes", payload.notes.trim());
  form.append("allow_overpayment", payload.allow_overpayment ? "1" : "0");
  if (payload.allocations?.length) form.append("allocations", JSON.stringify(payload.allocations));
  form.append("payment_proof", payload.payment_proof);
  return postFormData<{ data: ApPaymentDetailDto }>("/api/purchasing/payments", form);
}

export function fetchApPaymentPdfBlob(paymentId: string, signal?: AbortSignal): Promise<PdfBlobResult> {
  return fetchPdfBlob(`/api/purchasing/payments/${paymentId}/pdf`, "Failed to load AP Payment PDF.", signal);
}

export function downloadApPaymentPdf(paymentId: string, filename: string) {
  return downloadPdfBlobFile(`/api/purchasing/payments/${paymentId}/pdf`, filename, "Failed to download AP Payment PDF.");
}

export function downloadApPaymentProof(paymentId: string, fallbackBaseName: string) {
  return downloadAttachmentBlobFile(
    `/api/purchasing/payments/${paymentId}/payment-proof`,
    fallbackBaseName,
    "Failed to download payment proof.",
  );
}

export function fetchSupplierCreditLedger(
  supplierId: string,
  branchId?: string | null,
): Promise<ApiResponse<{ data: SupplierCreditLedgerDto }>> {
  const qs = buildQueryString({ branch_id: branchId });
  return apiRequest<{ data: SupplierCreditLedgerDto }>(
    `/api/purchasing/suppliers/${supplierId}/credit-ledger${qs}`,
    { method: "GET" },
  );
}

export function applySupplierCreditToBill(
  billId: string,
  payload: ApplySupplierCreditPayload,
): Promise<ApiResponse<ApplySupplierCreditResultDto>> {
  return postJson<ApplySupplierCreditResultDto>(`/api/purchasing/bills/${billId}/apply-credit`, payload);
}
