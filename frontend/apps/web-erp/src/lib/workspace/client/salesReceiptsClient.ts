import type {
  CustomerReceiptContextDto,
  CustomerReceiptDetailDto,
  CustomerReceiptDto,
  CustomerReceiptType,
  PaginationMetaDto,
} from "@japra/api-contract";
import { apiRequest, type ApiResponse } from "@/lib/apiClient";
import {
  buildQueryString,
  downloadAttachmentBlobFile,
  downloadCsvBlobFile,
  downloadPdfBlobFile,
  postFormData,
  postJson,
} from "./helpers";

export interface FetchCustomerReceiptsParams {
  q?: string;
  receipt_type?: "ALL" | CustomerReceiptType;
  unallocated_only?: boolean;
  customer_id?: string;
  page?: number;
  per_page?: number;
  sort?: string | null;
  dir?: "asc" | "desc";
}

export interface CustomerReceiptsListResponse {
  data: CustomerReceiptDto[];
  pagination?: PaginationMetaDto;
  type_counts?: Record<string, number>;
  unallocated_count?: number;
}

export function fetchCustomerReceipts(
  params?: FetchCustomerReceiptsParams,
): Promise<ApiResponse<CustomerReceiptsListResponse>> {
  const qs = buildQueryString({
    q: params?.q?.trim() || undefined,
    receipt_type:
      params?.receipt_type && params.receipt_type !== "ALL"
        ? params.receipt_type
        : undefined,
    unallocated_only: params?.unallocated_only ? "1" : undefined,
    customer_id: params?.customer_id || undefined,
    page: params?.page,
    per_page: params?.per_page,
    sort: params?.sort || undefined,
    dir: params?.sort ? params.dir : undefined,
  });

  return apiRequest<CustomerReceiptsListResponse>(`/api/sales/receipts${qs}`, {
    method: "GET",
  });
}

export function fetchCustomerReceiptDetail(
  receiptId: string,
): Promise<ApiResponse<{ data: CustomerReceiptDetailDto }>> {
  return apiRequest<{ data: CustomerReceiptDetailDto }>(
    `/api/sales/receipts/${receiptId}`,
    { method: "GET" },
  );
}

export function fetchCustomerReceiptContext(
  customerId: string,
  branchId?: string,
): Promise<ApiResponse<{ data: CustomerReceiptContextDto }>> {
  const qs = buildQueryString({
    customer_id: customerId,
    branch_id: branchId || undefined,
  });

  return apiRequest<{ data: CustomerReceiptContextDto }>(
    `/api/sales/receipts/customer-context${qs}`,
    { method: "GET" },
  );
}

export function createCustomerReceipt(payload: {
  branch_id?: string;
  customer_id: string;
  cash_bank_account_id: string;
  payment_date?: string;
  transfer_reference: string;
  received_amount: number;
  pph_withheld_amount?: number;
  pph_tax_category?: "PPH_23" | "PPH_4_2";
  pph_tax_rate?: number;
  pph_certificate_number?: string;
  pph_certificate_date?: string;
  currency_code?: string;
  exchange_rate?: number;
  receipt_type?: CustomerReceiptType;
  sales_order_id?: string;
  allow_overpayment?: boolean;
  notes?: string;
  allocations?: Array<{
    sales_invoice_id: string;
    amount: number;
  }>;
  payment_proof?: File | null;
}): Promise<
  ApiResponse<{
    data: CustomerReceiptDetailDto;
    owner_approved: boolean;
  }>
> {
  if (payload.payment_proof) {
    const form = new FormData();
    if (payload.branch_id) form.append("branch_id", payload.branch_id);
    form.append("customer_id", payload.customer_id);
    form.append("cash_bank_account_id", payload.cash_bank_account_id);
    if (payload.payment_date) form.append("payment_date", payload.payment_date);
    form.append("transfer_reference", payload.transfer_reference);
    form.append("received_amount", String(payload.received_amount));
    if (payload.pph_withheld_amount !== undefined && payload.pph_withheld_amount > 0) {
      form.append("pph_withheld_amount", String(payload.pph_withheld_amount));
    }
    if (payload.pph_tax_category) form.append("pph_tax_category", payload.pph_tax_category);
    if (payload.pph_tax_rate !== undefined) form.append("pph_tax_rate", String(payload.pph_tax_rate));
    if (payload.pph_certificate_number) form.append("pph_certificate_number", payload.pph_certificate_number);
    if (payload.pph_certificate_date) form.append("pph_certificate_date", payload.pph_certificate_date);
    if (payload.currency_code) form.append("currency_code", payload.currency_code);
    if (payload.exchange_rate !== undefined) {
      form.append("exchange_rate", String(payload.exchange_rate));
    }
    if (payload.receipt_type) form.append("receipt_type", payload.receipt_type);
    if (payload.sales_order_id) form.append("sales_order_id", payload.sales_order_id);
    if (payload.allow_overpayment !== undefined) {
      form.append("allow_overpayment", payload.allow_overpayment ? "1" : "0");
    }
    if (payload.notes) form.append("notes", payload.notes);
    if (payload.allocations) {
      payload.allocations.forEach((alloc, idx) => {
        form.append(`allocations[${idx}][sales_invoice_id]`, alloc.sales_invoice_id);
        form.append(`allocations[${idx}][amount]`, String(alloc.amount));
      });
    }
    form.append("payment_proof", payload.payment_proof);

    return postFormData<{
      data: CustomerReceiptDetailDto;
      owner_approved: boolean;
    }>("/api/sales/receipts", form);
  }

  return postJson<{
    data: CustomerReceiptDetailDto;
    owner_approved: boolean;
  }>("/api/sales/receipts", payload);
}

export function downloadCustomerReceiptPdf(
  receiptId: string,
  filename: string,
): Promise<{ ok: boolean; error?: string }> {
  return downloadPdfBlobFile(
    `/api/sales/receipts/${receiptId}/pdf`,
    filename,
    "Failed to download Customer Receipt PDF.",
  );
}

export function downloadCustomerReceiptPaymentProof(
  receiptId: string,
  receiptNumber: string,
): Promise<{ ok: boolean; error?: string }> {
  return downloadAttachmentBlobFile(
    `/api/sales/receipts/${receiptId}/payment-proof`,
    `${receiptNumber}-proof`,
    "Failed to download Customer Receipt payment proof.",
  );
}

export function downloadCustomerReceiptsCsv(
  params: {
    branch_id?: string | null;
    receipt_type?: "ALL" | CustomerReceiptType;
    unallocated_only?: boolean;
    q?: string;
    sort?: string | null;
    dir?: "asc" | "desc";
  } = {},
  filename = "customer-receipts.csv",
): Promise<{ ok: boolean; error?: string }> {
  const qs = buildQueryString({
    branch_id: params.branch_id,
    receipt_type:
      params.receipt_type && params.receipt_type !== "ALL"
        ? params.receipt_type
        : undefined,
    unallocated_only: params.unallocated_only ? "1" : undefined,
    q: params.q?.trim() || undefined,
    sort: params.sort || undefined,
    dir: params.sort ? params.dir : undefined,
  });
  return downloadCsvBlobFile(
    `/api/sales/receipts/export${qs}`,
    filename,
    "Failed to export Customer Receipts CSV.",
  );
}
