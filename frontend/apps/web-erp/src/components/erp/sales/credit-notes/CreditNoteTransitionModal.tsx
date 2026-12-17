"use client";

import type { CreditNoteDetailDto } from "@japra/api-contract";
import { formatIdr } from "@japra/shared";
import {
  ErpLifecycleConfirmModal,
  type ErpLifecycleConfirmModalProps,
} from "@/components/erp/shared/documents/ErpLifecycleConfirmModal";
import type { ErpSheetSummaryItem } from "@/components/erp/shared/overlays/ErpSheetModal";
import type { useCreditNoteDetail } from "./useCreditNoteDetail";

export type CreditNoteDetailViewState = ReturnType<typeof useCreditNoteDetail>;

function buildCreditNoteModalSubtitle(
  creditNote: CreditNoteDetailDto | null,
): string | undefined {
  if (!creditNote) return undefined;
  return `${creditNote.customer_name?.trim() || "Customer"} · ${creditNote.branch_name?.trim() || "Branch"}`;
}

function buildCreditNoteModalSummaryItems(
  creditNote: CreditNoteDetailDto,
): ErpSheetSummaryItem[] {
  const lineCount = creditNote.lines.length;
  return [
    {
      label: "Credit Total",
      value: formatIdr(creditNote.total_amount),
      mono: true,
    },
    {
      label: "Source Invoice",
      value: creditNote.invoice_number ?? "—",
      mono: true,
      tone: "muted",
    },
    {
      label: "Line Items",
      value: `${lineCount} ${lineCount === 1 ? "item" : "items"}`,
      mono: true,
      tone: "muted",
    },
  ];
}

export type CreditNoteLifecycleConfirmModalProps = Omit<
  ErpLifecycleConfirmModalProps<CreditNoteDetailDto>,
  "code" | "codeTitle" | "subtitle" | "summaryItems"
>;

/**
 * Shared confirmation dialog shell for credit note approval submission and Finance reversal posting.
 */
export function CreditNoteLifecycleConfirmModal({
  target,
  ...rest
}: CreditNoteLifecycleConfirmModalProps) {
  return (
    <ErpLifecycleConfirmModal
      {...rest}
      target={target}
      code={target?.cn_number}
      codeTitle="Credit Note number"
      subtitle={buildCreditNoteModalSubtitle(target)}
      summaryItems={buildCreditNoteModalSummaryItems}
    />
  );
}
