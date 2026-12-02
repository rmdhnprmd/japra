"use client";

import {
  ErpDocumentWhatsappForm,
  type ErpDocumentWhatsappFormProps,
} from "./ErpDocumentWhatsappForm";
import { ErpModalFrame } from "../overlays/ErpModalFrame";
import { ErpModal } from "../overlays/ErpOverlay";
import type { WhatsappLinkSharePayload } from "./ErpWhatsappLinkResultBox";

export interface ErpDocumentWhatsappModalProps<
  TResult extends WhatsappLinkSharePayload = WhatsappLinkSharePayload,
> extends ErpDocumentWhatsappFormProps<TResult> {
  open: boolean;
  entityKey: string | null;
  ariaLabel: string;
  title?: string;
  subtitle: string;
  onExited?: () => void;
}

/**
 * Shared modal for generating signed PDF links and sharing ERP documents over WhatsApp.
 */
export function ErpDocumentWhatsappModal<
  TResult extends WhatsappLinkSharePayload = WhatsappLinkSharePayload,
>({
  open,
  entityKey,
  ariaLabel,
  documentNumber,
  title = "Share Signed Link PDF via WhatsApp",
  subtitle,
  onClose,
  onExited,
  submitting,
  ...formProps
}: ErpDocumentWhatsappModalProps<TResult>) {
  return (
    <ErpModal
      open={open}
      onClose={onClose}
      onExited={onExited}
      panelClassName="w-full max-w-lg"
      ariaLabel={ariaLabel}
    >
      {entityKey ? (
        <ErpModalFrame
          eyebrow={documentNumber}
          title={title}
          subtitle={subtitle}
          onClose={onClose}
          closeDisabled={submitting}
          scrollable={false}
        >
          <ErpDocumentWhatsappForm<TResult>
            key={entityKey}
            documentNumber={documentNumber}
            submitting={submitting}
            onClose={onClose}
            {...formProps}
          />
        </ErpModalFrame>
      ) : null}
    </ErpModal>
  );
}
