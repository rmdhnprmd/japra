import type { CustomerReceiptContextOpenInvoiceDto } from "@japra/api-contract";

export type ReceiptCreateMode = "settlement" | "deposit";

export interface ParsedReceiptAllocation {
  sales_invoice_id: string;
  invoice_number: string;
  amount: number;
}

export function roundCurrency4(value: number): number {
  return Math.round(value * 10000) / 10000;
}

export function todayInTimezone(timeZone: string): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function parsePositiveAmount(raw: string): number {
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? roundCurrency4(parsed) : 0;
}

export function computeParsedAllocations(
  mode: ReceiptCreateMode,
  openInvoices: ReadonlyArray<CustomerReceiptContextOpenInvoiceDto>,
  allocationsMap: Readonly<Record<string, string>>,
): ParsedReceiptAllocation[] {
  if (mode !== "settlement") return [];

  const list: ParsedReceiptAllocation[] = [];
  for (const inv of openInvoices) {
    const raw = allocationsMap[inv.id];
    if (!raw) continue;
    const amt = Number(raw);
    if (Number.isFinite(amt) && amt > 0) {
      list.push({
        sales_invoice_id: inv.id,
        invoice_number: inv.invoice_number,
        amount: roundCurrency4(amt),
      });
    }
  }
  return list;
}

export function computeFifoAllocations(
  receivedAmount: number,
  openInvoices: ReadonlyArray<CustomerReceiptContextOpenInvoiceDto>,
): Record<string, string> {
  if (receivedAmount <= 0 || openInvoices.length === 0) return {};

  let budget = receivedAmount;
  const next: Record<string, string> = {};
  for (const inv of openInvoices) {
    if (budget <= 0.0001) break;
    const take = Math.min(budget, inv.remaining_balance);
    if (take > 0.0001) {
      next[inv.id] = String(roundCurrency4(take));
      budget = roundCurrency4(budget - take);
    }
  }
  return next;
}

export function resolveReceiptType(
  mode: ReceiptCreateMode,
  parsedAllocationsCount: number,
): "CUSTOMER_DEPOSIT" | "MULTI_INVOICE" | "INVOICE_PAYMENT" {
  if (mode === "deposit" || parsedAllocationsCount === 0) {
    return "CUSTOMER_DEPOSIT";
  }
  if (parsedAllocationsCount >= 2) {
    return "MULTI_INVOICE";
  }
  return "INVOICE_PAYMENT";
}

export interface ReceiptAllocationSummary {
  parsedAllocations: ParsedReceiptAllocation[];
  allocatedTotal: number;
  unallocatedAmount: number;
  totalOpenAr: number;
  allocationExceedsReceipt: boolean;
  hasInvoiceExceedingBalance: boolean;
  needsOverpaymentConfirmation: boolean;
  settlementWithoutAllocations: boolean;
}

export function computeReceiptAllocationSummary(
  mode: ReceiptCreateMode,
  receivedAmount: number,
  openInvoices: ReadonlyArray<CustomerReceiptContextOpenInvoiceDto>,
  allocationsMap: Readonly<Record<string, string>>,
  pphWithheldAmount = 0,
): ReceiptAllocationSummary {
  const parsedAllocations = computeParsedAllocations(
    mode,
    openInvoices,
    allocationsMap,
  );
  const allocatedTotal = roundCurrency4(
    parsedAllocations.reduce((sum, row) => sum + row.amount, 0),
  );
  const totalSettlement = roundCurrency4(
    receivedAmount + Math.max(0, pphWithheldAmount),
  );
  const unallocatedAmount = Math.max(
    0,
    roundCurrency4(totalSettlement - allocatedTotal),
  );
  const totalOpenAr = roundCurrency4(
    openInvoices.reduce((sum, inv) => sum + inv.remaining_balance, 0),
  );
  const allocationExceedsReceipt =
    mode === "settlement" && allocatedTotal > totalSettlement + 0.0001;
  const hasInvoiceExceedingBalance =
    mode === "settlement" &&
    openInvoices.some((inv) => {
      const val = Number(allocationsMap[inv.id] ?? "");
      return Number.isFinite(val) && val > inv.remaining_balance + 0.0001;
    });
  const needsOverpaymentConfirmation =
    mode === "settlement" &&
    parsedAllocations.length > 0 &&
    unallocatedAmount > 0.0001;
  const settlementWithoutAllocations =
    mode === "settlement" && parsedAllocations.length === 0;

  return {
    parsedAllocations,
    allocatedTotal,
    unallocatedAmount,
    totalOpenAr,
    allocationExceedsReceipt,
    hasInvoiceExceedingBalance,
    needsOverpaymentConfirmation,
    settlementWithoutAllocations,
  };
}

export function validateCustomerReceiptForm(params: {
  effectiveBranchId: string;
  customerId: string;
  cashBankAccountId: string;
  receivedAmount: number;
  pphWithheldAmount?: number;
  pphTaxCategory?: string;
  pphCertificateNumber?: string;
  hasInvoiceExceedingBalance: boolean;
  allocationExceedsReceipt: boolean;
}): string | null {
  if (
    !params.effectiveBranchId ||
    !params.customerId ||
    !params.cashBankAccountId ||
    params.receivedAmount <= 0
  ) {
    return "Complete branch, customer, Cash/Bank account, and receipt amount.";
  }
  if ((params.pphWithheldAmount ?? 0) > 0) {
    if (
      params.pphTaxCategory !== "PPH_23" &&
      params.pphTaxCategory !== "PPH_4_2"
    ) {
      return "Select PPh 23 or PPh 4(2) tax category when recording withholding tax.";
    }
    if (!params.pphCertificateNumber?.trim()) {
      return "Enter the Bukti Potong number when recording withholding tax.";
    }
  }
  if (params.hasInvoiceExceedingBalance) {
    return "One or more invoice allocations exceed that invoice's remaining open AR balance.";
  }
  if (params.allocationExceedsReceipt) {
    return "Total invoice allocations cannot exceed received transfer + PPh withheld amount.";
  }
  return null;
}

export function buildCreateCustomerReceiptPayload(params: {
  effectiveBranchId: string;
  customerId: string;
  cashBankAccountId: string;
  paymentDate: string;
  transferReference: string;
  receivedAmount: number;
  pphWithheldAmount?: number;
  pphTaxCategory?: "PPH_23" | "PPH_4_2";
  pphTaxRate?: number;
  pphCertificateNumber?: string;
  pphCertificateDate?: string;
  currencyCode?: string;
  exchangeRate?: number;
  mode: ReceiptCreateMode;
  salesOrderId: string;
  unallocatedAmount: number;
  confirmOverpayment: boolean;
  notes: string;
  paymentProofFile: File | null;
  parsedAllocations: ReadonlyArray<ParsedReceiptAllocation>;
}) {
  const receiptType = resolveReceiptType(
    params.mode,
    params.parsedAllocations.length,
  );
  const allowOverpayment =
    params.mode === "deposit" ||
    (params.unallocatedAmount > 0.0001 && params.confirmOverpayment);
  const hasPph = (params.pphWithheldAmount ?? 0) > 0;

  return {
    branch_id: params.effectiveBranchId,
    customer_id: params.customerId,
    cash_bank_account_id: params.cashBankAccountId,
    payment_date: params.paymentDate || undefined,
    transfer_reference: params.transferReference.trim(),
    received_amount: params.receivedAmount,
    pph_withheld_amount: hasPph ? params.pphWithheldAmount : undefined,
    pph_tax_category: hasPph ? params.pphTaxCategory : undefined,
    pph_tax_rate: hasPph ? params.pphTaxRate : undefined,
    pph_certificate_number: hasPph
      ? params.pphCertificateNumber?.trim()
      : undefined,
    pph_certificate_date: hasPph
      ? params.pphCertificateDate || params.paymentDate || undefined
      : undefined,
    currency_code: params.currencyCode || "IDR",
    exchange_rate: params.exchangeRate ?? 1,
    receipt_type: receiptType,
    sales_order_id:
      params.mode === "deposit" && params.salesOrderId
        ? params.salesOrderId
        : undefined,
    allow_overpayment: allowOverpayment,
    notes: params.notes.trim() || undefined,
    payment_proof: params.paymentProofFile,
    allocations:
      params.mode === "settlement"
        ? params.parsedAllocations.map((row) => ({
            sales_invoice_id: row.sales_invoice_id,
            amount: row.amount,
          }))
        : [],
  };
}
