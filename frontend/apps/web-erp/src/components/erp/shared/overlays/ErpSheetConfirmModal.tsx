"use client";

import { AlertCircle } from "lucide-react";
import type { FormEvent, ReactNode, RefObject } from "react";
import { ErpSplitFormCanvas } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import type { ErpButtonVariant } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpGovernanceNote } from "@/components/erp/shared/ui/ErpGovernanceNote";
import { ErpSheetModal } from "./ErpSheetModal";
import { ErpLockedCodeBadge } from "./ErpSheetModalParts";

export interface ErpSheetConfirmModalProps {
  open: boolean;
  onClose: () => void;
  onExited?: () => void;
  returnFocusRef?: RefObject<HTMLElement | null>;
  title: ReactNode;
  titleId: string;
  titleBadge?: ReactNode;
  code?: string | null;
  codeTitle?: string;
  subtitle?: ReactNode;
  panelClassName?: string;
  submitting?: boolean;
  confirmDisabled?: boolean;
  cancelLabel?: string;
  confirmLabel?: ReactNode;
  confirmIcon?: ReactNode;
  confirmVariant?: ErpButtonVariant;
  footerNote?: ReactNode;
  errorTitle?: string;
  errorMessage?: string | null;
  onConfirm: () => void | Promise<unknown>;
  children: ReactNode;
}

/**
 * Quiet-luxury confirmation modal built on ErpSheetModal for destructive or
 * high-impact record actions (e.g. Delete Customer, Delete Supplier, Archive).
 */
export function ErpSheetConfirmModal({
  open,
  onClose,
  onExited,
  returnFocusRef,
  title,
  titleId,
  titleBadge,
  code,
  codeTitle,
  subtitle,
  panelClassName = "w-full max-w-md",
  submitting = false,
  confirmDisabled = false,
  cancelLabel = "Cancel",
  confirmLabel = "Confirm",
  confirmIcon,
  confirmVariant = "danger",
  footerNote,
  errorTitle = "Action Blocked",
  errorMessage,
  onConfirm,
  children,
}: ErpSheetConfirmModalProps) {
  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting || confirmDisabled) return;
    void onConfirm();
  }

  return (
    <ErpSheetModal
      open={open}
      onClose={onClose}
      onExited={onExited}
      returnFocusRef={returnFocusRef}
      title={title}
      titleId={titleId}
      titleBadge={
        titleBadge ??
        (code ? <ErpLockedCodeBadge code={code} title={codeTitle} /> : undefined)
      }
      subtitle={subtitle}
      panelClassName={panelClassName}
      onSubmit={handleSubmit}
      submitting={submitting}
      submitDisabled={confirmDisabled}
      cancelLabel={cancelLabel}
      submitLabel={confirmLabel}
      submitIcon={confirmIcon}
      submitVariant={confirmVariant}
      footerLeading={footerNote}
    >
      <ErpSplitFormCanvas className="px-5 py-5 sm:px-7 sm:py-6 lg:px-7 lg:py-6">
        {children}

        {errorMessage ? (
          <section role="alert" className="pt-5">
            <ErpGovernanceNote
              icon={AlertCircle}
              tone="danger"
              title={errorTitle}
            >
              <span className="text-danger">{errorMessage}</span>
            </ErpGovernanceNote>
          </section>
        ) : null}
      </ErpSplitFormCanvas>
    </ErpSheetModal>
  );
}
