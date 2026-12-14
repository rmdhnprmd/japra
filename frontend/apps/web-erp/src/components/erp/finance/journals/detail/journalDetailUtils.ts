import type { JournalEntryDetailDto } from "@japra/api-contract";
import { JOURNAL_ROUTES } from "@/components/erp/finance/journals/journalUtils";
import type { ErpDocumentAuditEntry } from "@/components/erp/shared/documents/ErpDocumentAuditCard";
import { formatDateId, formatEnumLabel } from "@/lib/workspace/formatters";

export interface JournalDetailLineSummary {
  debitLineCount: number;
  creditLineCount: number;
  variance: number;
  isBalanced: boolean;
}

/**
 * Resolves the source ERP record href for a posted GL journal entry, when applicable.
 */
export function resolveJournalSourceLink(entry: JournalEntryDetailDto): string | null {
  if (!entry.source_id) return null;
  const src = entry.source_type.toUpperCase();
  if (src === "MANUAL" || src === "OPENING_BALANCE") return `/approvals/${entry.source_id}`;
  if (src === "REVERSAL" && entry.parent_entry) {
    return JOURNAL_ROUTES.detail(entry.parent_entry.id);
  }
  if (src === "AP_PAYMENT" || src === "AP_BILL_VERIFY") return `/finance/ap/${entry.source_id}`;
  if (src === "BANK_RECONCILIATION") {
    return `/finance/cash-bank/reconciliations/${entry.source_id}`;
  }
  if (src === "SHORTAGE_CLAIM_WRITE_OFF" || src === "SHORTAGE_CLAIM_CASH") {
    return `/finance/periods/shortage-claims/${entry.source_id}`;
  }
  if (src === "SALES_INVOICE" || src === "AR_RECEIPT" || src === "AR_CREDIT_APPLICATION") {
    return `/sales/invoices/${entry.source_id}`;
  }
  if (src === "CUSTOMER_RECEIPT") return `/sales/receipts/${entry.source_id}`;
  if (src === "CUSTOMER_REFUND") return `/sales/customers/${entry.source_id}`;
  if (src === "CREDIT_NOTE" || src === "CREDIT_NOTE_RETURN") {
    return `/sales/credit-notes/${entry.source_id}`;
  }
  if (src === "GRN") return `/purchasing/grns/${entry.source_id}`;
  return null;
}

/**
 * Computes debit/credit line counts and double-entry balance status for a journal detail view.
 */
export function summarizeJournalDetailLines(
  entry: JournalEntryDetailDto,
): JournalDetailLineSummary {
  let debitLineCount = 0;
  let creditLineCount = 0;

  for (const line of entry.lines) {
    if (line.debit > 0) debitLineCount += 1;
    if (line.credit > 0) creditLineCount += 1;
  }

  const variance = Math.abs(entry.total_debit - entry.total_credit);
  return {
    debitLineCount,
    creditLineCount,
    variance,
    isBalanced: variance < 0.01,
  };
}

/**
 * Formats the concise page-header subtitle for `/finance/journals/[id]`.
 */
export function buildJournalHeaderSubtitle(entry: JournalEntryDetailDto): string {
  return [
    formatEnumLabel(entry.source_type),
    entry.branch_name,
    entry.posting_date ? formatDateId(entry.posting_date) : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

/**
 * Builds fallback audit entries when a journal record has no full approval timeline.
 */
export function buildJournalAuditEntries(
  entry: JournalEntryDetailDto,
): ErpDocumentAuditEntry[] {
  return [
    {
      label: "Posted to GL",
      actor: entry.created_by_name ?? "System / GL",
      timestamp: entry.transaction_date,
    },
    ...(entry.reversal_entry
      ? [
          {
            label: "Reversed",
            actor: entry.reversal_entry.journal_number,
            timestamp: entry.reversal_entry.created_at,
          },
        ]
      : []),
  ];
}
