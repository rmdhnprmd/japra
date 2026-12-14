import type {
  DebitNoteDetailDto,
  DebitNoteDto,
  DebitNoteReturnType,
  DebitNoteStatus,
} from "@japra/api-contract";
import type { ErpDocumentAuditEntry } from "@/components/erp/shared/documents/ErpDocumentAuditCard";
import type { ErpStatusBadgeTone } from "@/components/erp/shared/ui/ErpStatusBadge";
import { resolveErpStatusTone } from "@/components/erp/shared/utils/erpStatusTone";

const DEBIT_NOTE_TONE_OVERRIDES = {
  APPROVED: "sky",
  DRAFT: "neutral",
} as const;

export function resolveDebitNoteBadgeTone(
  status: DebitNoteStatus | string,
): ErpStatusBadgeTone {
  return resolveErpStatusTone(status, DEBIT_NOTE_TONE_OVERRIDES);
}

export function resolveReturnTypeBadgeTone(
  returnType: DebitNoteReturnType,
): ErpStatusBadgeTone {
  return returnType === "PHYSICAL_RETURN" ? "warning" : "neutral";
}

export function formatReturnTypeLabel(
  returnType: DebitNoteReturnType,
): string {
  return returnType === "PHYSICAL_RETURN"
    ? "Physical Return"
    : "Price Adjustment";
}

export function resolveDebitNotePrintLabel(status: DebitNoteStatus | string): string {
  return status === "DRAFT" ? "Preview Draft" : "Print / PDF";
}

export function isDebitNoteReadyToDispatch(dn: Pick<DebitNoteDto, "status" | "return_type" | "return_dispatched_at">): boolean {
  return (
    dn.status === "APPROVED" &&
    dn.return_type === "PHYSICAL_RETURN" &&
    !dn.return_dispatched_at
  );
}

export function isDebitNoteReadyToPost(dn: Pick<DebitNoteDto, "status" | "return_type" | "return_dispatched_at">): boolean {
  return (
    dn.status === "APPROVED" &&
    (dn.return_type !== "PHYSICAL_RETURN" || Boolean(dn.return_dispatched_at))
  );
}

function hasTimelineAction(dn: DebitNoteDetailDto, keyword: string): boolean {
  return Boolean(
    dn.audit_timeline?.some((step) =>
      step.action.toUpperCase().includes(keyword),
    ),
  );
}

export function buildDebitNoteAuditEntries(
  dn: DebitNoteDetailDto,
): ErpDocumentAuditEntry[] {
  return [
    {
      label: "Created",
      actor: dn.created_by_name ?? "Purchasing Staff",
      timestamp: dn.created_at,
    },
    ...(dn.status === "PENDING_APPROVAL" && !hasTimelineAction(dn, "SUBMIT")
      ? [
          {
            label: "Submitted",
            actor: dn.created_by_name ?? "Purchasing Staff",
          },
        ]
      : []),
    ...(dn.approved_at || dn.approved_by_name
      ? [
          {
            label: "Approved",
            actor: dn.approved_by_name ?? "Approver",
            timestamp: dn.approved_at,
          },
        ]
      : []),
    ...(dn.return_dispatched_at || dn.return_dispatched_by_name
      ? [
          {
            label: "Return Dispatched",
            actor: dn.return_dispatched_by_name ?? "Warehouse",
            timestamp: dn.return_dispatched_at,
          },
        ]
      : []),
    ...(dn.posted_at || dn.posted_by_name
      ? [
          {
            label: "Posted to Finance",
            actor: dn.posted_by_name ?? "Accountant",
            timestamp: dn.posted_at,
          },
        ]
      : []),
    ...(dn.status === "REJECTED" && !hasTimelineAction(dn, "REJECT")
      ? [
          {
            label: "Status",
            actor: "Rejected",
            note: "Rejected during approval; no return dispatch or AP debit applied.",
          },
        ]
      : []),
    ...(dn.status === "CANCELLED" && !hasTimelineAction(dn, "CANCEL")
      ? [
          {
            label: "Status",
            actor: dn.cancelled_by_name ?? "Cancelled",
            timestamp: dn.cancelled_at,
            note: dn.cancellation_reason ?? "Cancelled while still in draft.",
          },
        ]
      : []),
  ];
}
