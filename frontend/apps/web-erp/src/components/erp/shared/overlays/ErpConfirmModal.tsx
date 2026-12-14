"use client";

import type { ReactNode, RefObject } from "react";
import { ErpModalError, ErpModalFooter, ErpModalFrame } from "./ErpModalChrome";
import { ErpModal } from "./ErpOverlay";

interface ErpConfirmModalProps {
  open: boolean;
  onClose: () => void;
  onExited?: () => void;
  ariaLabel: string;
  eyebrow?: ReactNode;
  eyebrowTone?: "accent" | "danger";
  title: ReactNode;
  errorMessage?: string | null;
  submitting?: boolean;
  confirmDisabled?: boolean;
  cancelLabel?: string;
  confirmLabel: string;
  confirmTone?: "accent" | "cta" | "danger" | "positive" | "warning";
  onConfirm: () => void;
  panelClassName?: string;
  returnFocusRef?: RefObject<HTMLElement | null>;
  children: ReactNode;
}

/**
 * Reusable confirmation / destructive action modal built on ErpModal and ErpModalFrame.
 */
export function ErpConfirmModal({
  open,
  onClose,
  onExited,
  ariaLabel,
  eyebrow,
  eyebrowTone = "danger",
  title,
  errorMessage,
  submitting = false,
  confirmDisabled = false,
  cancelLabel = "Cancel",
  confirmLabel,
  confirmTone = "danger",
  onConfirm,
  panelClassName = "w-full max-w-md",
  returnFocusRef,
  children,
}: ErpConfirmModalProps) {
  return (
    <ErpModal
      open={open}
      onClose={onClose}
      onExited={onExited}
      panelClassName={panelClassName}
      ariaLabel={ariaLabel}
      returnFocusRef={returnFocusRef}
    >
      <ErpModalFrame
        eyebrow={eyebrow}
        eyebrowTone={eyebrowTone}
        title={title}
        onClose={onClose}
        closeDisabled={submitting}
        scrollable={false}
      >
        <div className="mt-4 space-y-3 text-xs">
          <ErpModalError message={errorMessage} />
          {children}
        </div>
        <ErpModalFooter
          className="mt-5"
          onCancel={onClose}
          cancelLabel={cancelLabel}
          submitting={submitting}
          submitDisabled={confirmDisabled}
          submitType="button"
          submitTone={confirmTone}
          submitLabel={confirmLabel}
          onSubmitClick={onConfirm}
        />
      </ErpModalFrame>
    </ErpModal>
  );
}
