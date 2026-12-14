"use client";

import type { DebitNoteDetailDto } from "@japra/api-contract";
import { formatIdr } from "@japra/shared";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import {
  ErpSheetConfirmModal,
  ErpSheetSummaryStrip,
  type ErpSheetSummaryItem,
} from "@/components/erp/shared/overlays/ErpSheetModal";
import { ErpGovernanceNote } from "@/components/erp/shared/ui/ErpGovernanceNote";
import { formatReturnTypeLabel } from "./debitNoteUtils";
import type { useDebitNoteDetail } from "./useDebitNoteDetail";

export type DebitNoteDetailViewState = ReturnType<typeof useDebitNoteDetail>;

function buildModalSummaryItems(dn: DebitNoteDetailDto): ErpSheetSummaryItem[] {
  return [
    {
      label: "Debit Total",
      value: formatIdr(dn.total_amount),
      mono: true,
    },
    {
      label: "Return Type",
      value: formatReturnTypeLabel(dn.return_type),
      tone: "muted",
    },
    {
      label: "Source Bill",
      value: dn.bill_number ?? "Standalone",
      mono: Boolean(dn.bill_number),
      tone: "muted",
    },
  ];
}

export function DebitNoteLifecycleConfirmModal({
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
  target: DebitNoteDetailDto | null;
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
  body: (dn: DebitNoteDetailDto) => ReactNode;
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
      code={target?.dn_number}
      codeTitle="Debit Note number"
      subtitle={
        target
          ? `${target.supplier_name?.trim() || "Supplier"} · ${target.branch_name?.trim() || "Branch"}`
          : undefined
      }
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
            <ErpSheetSummaryStrip items={buildModalSummaryItems(target)} />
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
