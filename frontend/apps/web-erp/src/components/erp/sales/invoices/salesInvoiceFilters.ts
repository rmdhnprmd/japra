import type { SalesInvoiceDto, SalesInvoiceStatus } from "@japra/api-contract";
import { matchesSalesDocumentSearch } from "@/components/erp/sales/shared/salesDocumentUtils";
import type { StatusLabelOption } from "@/components/erp/shared/hooks/useErpListFilter";

export type InvoiceStatusFilter = "ALL" | SalesInvoiceStatus;

export const INVOICE_STATUS_LABELS: ReadonlyArray<StatusLabelOption<InvoiceStatusFilter>> = [
  { key: "ALL", label: "All" },
  { key: "DRAFT", label: "Draft" },
  { key: "ISSUED", label: "Issued" },
  { key: "PARTIALLY_PAID", label: "Partially Paid" },
  { key: "PAID", label: "Paid" },
  { key: "OVERDUE", label: "Overdue" },
  { key: "VOIDED", label: "Voided" },
];

export function matchesInvoiceSearch(inv: SalesInvoiceDto, query: string): boolean {
  if (matchesSalesDocumentSearch(inv.invoice_number, inv, query)) return true;
  if ((inv.tax_invoice_no ?? "").toLowerCase().includes(query)) return true;
  if ((inv.so_number ?? "").toLowerCase().includes(query)) return true;
  if ((inv.ar_payment_reference ?? "").toLowerCase().includes(query)) return true;
  return inv.lines.some((line) => line.description.toLowerCase().includes(query));
}
