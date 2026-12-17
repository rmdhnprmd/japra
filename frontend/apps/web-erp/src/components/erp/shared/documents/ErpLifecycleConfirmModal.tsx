"use client";

import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import {
  ErpSheetConfirmModal,
  ErpSheetSummaryStrip,
  type ErpSheetSummaryItem,
} from "@/components/erp/shared/overlays/ErpSheetModal";
import { ErpGovernanceNote } from "@/components/erp/shared/ui/ErpGovernanceNote";

export interface ErpLifecycleConfirmModalProps<T> {
  open: boolean;
  target: T | null;
  onClose: () => void;
  onExited?: () => void;
  onConfirm: () => void;
  submitting: boolean;
  errorMessage?: string | null;
  title: string;
  titleId: string;
  code?: string;
  codeTitle?: string;
  subtitle?: string;
  summaryItems: (target: T) => ReadonlyArray<ErpSheetSummaryItem>;
  cancelLabel: string;
  confirmLabel: string;
  confirmIcon?: ReactNode;
  confirmVariant?: "primary" | "danger";
  footerNote?: string;
  errorTitle: string;
  body: (target: T) => ReactNode;
  governanceIcon: LucideIcon;
  governanceTone: "accent" | "warning" | "danger";
  governanceTitle: string;
  governanceBody: ReactNode;
}

/**
 * Shared confirmation dialog shell for document lifecycle transitions
 * (approval submission, dispatch, ledger posting) with summary strip and governance notice.
 */
export function ErpLifecycleConfirmModal<T>({
  open,
  target,
  onClose,
  onExited,
  onConfirm,
  submitting,
  errorMessage,
  title,
  titleId,
  code,
  codeTitle,
  subtitle,
  summaryItems,
  cancelLabel,
  confirmLabel,
  confirmIcon,
  confirmVariant = "primary",
  footerNote,
  errorTitle,
  body,
  governanceIcon,
  governanceTone,
  governanceTitle,
  governanceBody,
}: ErpLifecycleConfirmModalProps<T>) {
  return (
    <ErpSheetConfirmModal
      open={open && Boolean(target)}
      onClose={onClose}
      onExited={onExited}
      title={title}
      titleId={titleId}
      code={code}
      codeTitle={codeTitle}
      subtitle={subtitle}
      panelClassName="w-full max-w-lg"
      submitting={submitting}
      cancelLabel={cancelLabel}
      confirmLabel={confirmLabel}
      confirmIcon={confirmIcon}
      confirmVariant={confirmVariant}
      footerNote={footerNote}
      errorTitle={errorTitle}
      errorMessage={errorMessage}
      onConfirm={onConfirm}
    >
      {target ? (
        <>
          <section className="pb-5">
            <ErpSheetSummaryStrip items={[...summaryItems(target)]} />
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
