"use client";

import type { CreditNoteDetailDto } from "@japra/api-contract";
import { formatIdr } from "@japra/shared";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import {
  ErpSheetConfirmModal,
  ErpSheetSummaryStrip,
  type ErpSheetSummaryItem,
} from "@/components/erp/shared/overlays/ErpSheetModal";
import { ErpGovernanceNote } from "@/components/erp/shared/ui/ErpGovernanceNote";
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

/**
 * Shared confirmation dialog shell for credit note approval submission and Finance reversal posting.
 */
export function CreditNoteLifecycleConfirmModal({
  open,
  target,
  onClose,
  onExited,
  onConfirm,
  submitting,
  errorMessage,
  title,
  titleId,
  cancelLabel,
  confirmLabel,
  confirmIcon,
  footerNote,
  errorTitle,
  body,
  governanceIcon,
  governanceTone,
  governanceTitle,
  governanceBody,
}: {
  open: boolean;
  target: CreditNoteDetailDto | null;
  onClose: () => void;
  onExited: () => void;
  onConfirm: () => void;
  submitting: boolean;
  errorMessage: string | null;
  title: string;
  titleId: string;
  cancelLabel: string;
  confirmLabel: string;
  confirmIcon: ReactNode;
  footerNote: string;
  errorTitle: string;
  body: (creditNote: CreditNoteDetailDto) => ReactNode;
  governanceIcon: LucideIcon;
  governanceTone: "accent" | "warning";
  governanceTitle: string;
  governanceBody: string;
}) {
  return (
    <ErpSheetConfirmModal
      open={open && Boolean(target)}
      onClose={onClose}
      onExited={onExited}
      title={title}
      titleId={titleId}
      code={target?.cn_number}
      codeTitle="Credit Note number"
      subtitle={buildCreditNoteModalSubtitle(target)}
      panelClassName="w-full max-w-lg"
      submitting={submitting}
      cancelLabel={cancelLabel}
      confirmLabel={confirmLabel}
      confirmIcon={confirmIcon}
      confirmVariant="primary"
      footerNote={footerNote}
      errorTitle={errorTitle}
      errorMessage={errorMessage}
      onConfirm={onConfirm}
    >
      {target ? (
        <>
          <section className="pb-5">
            <ErpSheetSummaryStrip
              items={buildCreditNoteModalSummaryItems(target)}
            />
          </section>

          <section className="py-5">{body(target)}</section>

          <section className="pt-5">
            <ErpGovernanceNote
              icon={governanceIcon}
              tone={governanceTone}
              title={governanceTitle}
            >
              {governanceBody}
            </ErpGovernanceNote>
          </section>
        </>
      ) : null}
    </ErpSheetConfirmModal>
  );
}
