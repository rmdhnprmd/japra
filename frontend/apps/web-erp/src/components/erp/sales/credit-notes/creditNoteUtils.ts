import type {
  CreditNoteDetailDto,
  CreditNoteLineDto,
  CreditNoteStatus,
  ReturnCondition,
} from "@japra/api-contract";
import type { ErpDocumentAuditEntry } from "@/components/erp/shared/documents/ErpDocumentAuditCard";
import type { ErpStatusBadgeTone } from "@/components/erp/shared/ui/ErpStatusBadge";
import { resolveErpStatusTone } from "@/components/erp/shared/utils/erpStatusTone";

const CREDIT_NOTE_TONE_OVERRIDES = {
  APPROVED: "sky",
  DRAFT: "neutral",
} as const;

/**
 * Semantic status badge tone shared across Credit Notes list and detail workspaces.
 */
export function resolveCreditNoteBadgeTone(
  status: CreditNoteStatus,
): ErpStatusBadgeTone {
  return resolveErpStatusTone(status, CREDIT_NOTE_TONE_OVERRIDES);
}

/**
 * Semantic badge tone for Credit Note line return conditions.
 */
export function resolveReturnConditionBadgeTone(
  condition: ReturnCondition,
): ErpStatusBadgeTone {
  switch (condition) {
    case "AVAILABLE":
      return "mint";
    case "DAMAGED_QUARANTINE":
      return "warning";
    case "PRICE_ADJUSTMENT":
    default:
      return "neutral";
  }
}

export function resolveCreditNotePrintLabel(status: CreditNoteStatus): string {
  return status === "DRAFT" ? "Preview Draft" : "Print / PDF";
}

export interface CreditNoteQuantitySummary {
  total: number;
  restock: number;
  damaged: number;
  adjustment: number;
}

export function summarizeCreditNoteQuantities(
  lines: ReadonlyArray<Pick<CreditNoteLineDto, "qty" | "return_condition">>,
): CreditNoteQuantitySummary {
  return lines.reduce<CreditNoteQuantitySummary>(
    (acc, line) => {
      const qty = Number(line.qty) || 0;
      acc.total += qty;
      if (line.return_condition === "AVAILABLE") {
        acc.restock += qty;
      } else if (line.return_condition === "DAMAGED_QUARANTINE") {
        acc.damaged += qty;
      } else {
        acc.adjustment += qty;
      }
      return acc;
    },
    { total: 0, restock: 0, damaged: 0, adjustment: 0 },
  );
}

function hasTimelineAction(
  creditNote: CreditNoteDetailDto,
  keyword: string,
): boolean {
  return Boolean(
    creditNote.audit_timeline?.some((step) =>
      step.action.toUpperCase().includes(keyword),
    ),
  );
}

/**
 * Builds fallback audit entries when timeline steps omit lifecycle milestones.
 */
export function buildCreditNoteAuditEntries(
  creditNote: CreditNoteDetailDto,
): ErpDocumentAuditEntry[] {
  return [
    {
      label: "Created",
      actor: creditNote.created_by_name ?? "Sales Staff",
      timestamp: creditNote.created_at,
    },
    ...(creditNote.status === "PENDING_APPROVAL" &&
    !hasTimelineAction(creditNote, "SUBMIT")
      ? [
          {
            label: "Submitted",
            actor: creditNote.created_by_name ?? "Sales Staff",
          },
        ]
      : []),
    ...(creditNote.approved_by_name
      ? [{ label: "Approved", actor: creditNote.approved_by_name }]
      : []),
    ...(creditNote.return_received_at || creditNote.return_received_by_name
      ? [
          {
            label: "Return Received",
            actor: creditNote.return_received_by_name ?? "Warehouse",
            timestamp: creditNote.return_received_at,
          },
        ]
      : []),
    ...(creditNote.posted_at || creditNote.posted_by_name
      ? [
          {
            label: "Posted to Finance",
            actor: creditNote.posted_by_name ?? "Accountant",
            timestamp: creditNote.posted_at,
          },
        ]
      : []),
    ...(creditNote.status === "REJECTED" &&
    !hasTimelineAction(creditNote, "REJECT")
      ? [
          {
            label: "Status",
            actor: "Rejected",
            note: "Rejected during approval; no inventory return or AR reversal applied.",
          },
        ]
      : []),
    ...(creditNote.status === "CANCELLED" &&
    !hasTimelineAction(creditNote, "CANCEL")
      ? [
          {
            label: "Status",
            actor: "Cancelled",
            note: "Cancelled before posting; no inventory return or AR reversal applied.",
          },
        ]
      : []),
  ];
}
