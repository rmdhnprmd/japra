import type {
  SalesInvoiceDetailDto,
  SalesInvoiceDisplayStatus,
  SalesInvoiceDto,
  SalesInvoiceLineDto,
  SalesInvoiceStatus,
} from "@japra/api-contract";
import { formatIdr } from "@japra/shared";
import type { ErpDocumentAuditEntry } from "@/components/erp/shared/documents/ErpDocumentAuditCard";
import type { ErpDetailSpecRow } from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { resolveErpStatusTone } from "@/components/erp/shared/utils/erpStatusTone";
import { formatIsoDateInTimezone } from "@/lib/workspace/formatters";

export const SALES_INVOICE_TONE_OVERRIDES = {
  DRAFT: "neutral",
  ISSUED: "neutral",
  OVERDUE: "warning",
} as const;

export function resolveSalesInvoiceBadgeTone(
  status: SalesInvoiceStatus | string,
) {
  return resolveErpStatusTone(status, SALES_INVOICE_TONE_OVERRIDES);
}

export function summarizeSalesInvoiceQuantities(
  lines: ReadonlyArray<SalesInvoiceLineDto>,
): number {
  return lines.reduce((sum, line) => sum + line.qty, 0);
}

export function computeSalesInvoiceSettlementPercent(
  invoice: Pick<
    SalesInvoiceDto,
    "status" | "total_amount" | "paid_amount" | "credited_amount"
  >,
): number {
  if (invoice.status === "DRAFT" || invoice.status === "VOIDED") return 0;
  if (invoice.total_amount <= 0) return 0;
  const settled = invoice.paid_amount + invoice.credited_amount;
  return Math.max(0, Math.min(100, Math.round((settled / invoice.total_amount) * 100)));
}

export function isSalesInvoiceOverdue(
  invoice: Pick<SalesInvoiceDto, "status" | "remaining_balance" | "due_date">,
  timezone?: string | null,
): boolean {
  if (
    invoice.status === "DRAFT" ||
    invoice.status === "PAID" ||
    invoice.status === "VOIDED"
  ) {
    return false;
  }
  if (invoice.remaining_balance <= 0.0001 || !invoice.due_date) {
    return false;
  }
  const todayIso = formatIsoDateInTimezone(new Date(), timezone);
  return invoice.due_date.slice(0, 10) < todayIso;
}

export function resolveSalesInvoiceDisplayStatus(
  invoice: Pick<SalesInvoiceDto, "status" | "remaining_balance" | "due_date">,
  timezone?: string | null,
): SalesInvoiceDisplayStatus {
  return isSalesInvoiceOverdue(invoice, timezone) ? "OVERDUE" : invoice.status;
}

export function buildSalesInvoiceAuditEntries(
  invoice: SalesInvoiceDetailDto,
): ErpDocumentAuditEntry[] {
  const initialLabel =
    invoice.status === "DRAFT"
      ? "Draft Created"
      : invoice.status === "VOIDED"
        ? "Draft Voided"
        : "Issued";

  return [
    {
      label: initialLabel,
      actor: invoice.created_by_name ?? "Sales Staff",
      timestamp: invoice.created_at,
    },
    ...(invoice.ar_verified_by_name || invoice.ar_verified_at
      ? [
          {
            label: "AR Verified",
            actor: invoice.ar_verified_by_name ?? "Verified",
            timestamp: invoice.ar_verified_at,
            statusHint: invoice.ar_payment_reference
              ? `Ref: ${invoice.ar_payment_reference}`
              : undefined,
          },
        ]
      : []),
  ];
}

export function buildSalesInvoiceFinancialExtraRows(
  invoice: Pick<
    SalesInvoiceDetailDto,
    "paid_amount" | "credited_amount" | "remaining_balance" | "status" | "customer_credit_generated"
  >,
): ErpDetailSpecRow[] {
  return [
    {
      label: "Paid Amount",
      value: formatIdr(invoice.paid_amount),
      mono: true,
      tone: invoice.paid_amount > 0 ? "positive" : "muted",
    },
    ...(invoice.credited_amount > 0
      ? [
          {
            label: "Credited (CN)",
            value: `−${formatIdr(invoice.credited_amount)}`,
            mono: true,
            tone: "danger" as const,
          },
        ]
      : []),
    ...((invoice.customer_credit_generated ?? 0) > 0
      ? [
          {
            label: "Customer Credit (2115)",
            value: formatIdr(invoice.customer_credit_generated ?? 0),
            mono: true,
            tone: "default" as const,
          },
        ]
      : []),
    {
      label: "Open Balance",
      value: formatIdr(invoice.remaining_balance),
      mono: true,
      tone:
        invoice.remaining_balance <= 0
          ? "positive"
          : invoice.status === "OVERDUE"
            ? "danger"
            : "default",
    },
  ];
}
