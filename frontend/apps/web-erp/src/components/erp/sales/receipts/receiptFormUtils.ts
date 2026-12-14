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
