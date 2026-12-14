"use client";

import { Copy, MessageCircle } from "lucide-react";
import { useState, type FormEvent, type RefObject } from "react";
import { useClipboardCopy } from "@/components/shared/useClipboardCopy";
import { ErpDocumentWhatsappForm } from "./ErpDocumentWhatsappForm";
import type { WhatsappLinkSharePayload } from "./ErpWhatsappLinkResultBox";
import { ErpButton } from "../forms/ErpFormPrimitives";
import {
  ErpLockedCodeBadge,
  ErpSheetModal,
} from "../overlays/ErpSheetModal";

export interface ErpDocumentWhatsappModalProps<
  TResult extends WhatsappLinkSharePayload = WhatsappLinkSharePayload,
> {
  open: boolean;
  entityKey: string | null;
  ariaLabel: string;
  documentNumber: string;
  title?: string;
  subtitle: string;
  recipientName: string;
  recipientLabel?: string;
  recipientAvatarUrl?: string | null;
  totalAmount: number;
  amountLabel?: string;
  initialPhone: string;
  phoneFieldId: string;
  phoneLabel: string;
  expiresFieldId: string;
  messageFieldId: string;
  signedUrlInputId: string;
  missingPhoneMessage: string;
  messagePlaceholder: string;
  lastSentAt?: string | null;
  lastSentTo?: string | null;
  submitting: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onExited?: () => void;
  returnFocusRef?: RefObject<HTMLElement | null>;
  onGenerateLink: (payload: {
    recipient_phone?: string;
    custom_message?: string;
    expires_in_days: number;
  }) => Promise<TResult | null>;
}

/**
 * Shared Quiet-Luxury modal for generating signed PDF links and sharing ERP
 * documents over WhatsApp.
 */
export function ErpDocumentWhatsappModal<
  TResult extends WhatsappLinkSharePayload = WhatsappLinkSharePayload,
>({
  open,
  entityKey,
  documentNumber,
  title = "Share via WhatsApp",
  subtitle,
  recipientName,
  recipientLabel,
  recipientAvatarUrl,
  totalAmount,
  amountLabel,
  initialPhone,
  phoneFieldId,
  phoneLabel,
  expiresFieldId,
  messageFieldId,
  signedUrlInputId,
  missingPhoneMessage,
  messagePlaceholder,
  lastSentAt,
  lastSentTo,
  submitting,
  errorMessage,
  onClose,
  onExited,
  returnFocusRef,
  onGenerateLink,
}: ErpDocumentWhatsappModalProps<TResult>) {
  const isOpen = open && Boolean(entityKey);
  const [recipientPhone, setRecipientPhone] = useState(initialPhone);
  const [customMessage, setCustomMessage] = useState("");
  const [expiresInDays, setExpiresInDays] = useState(7);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [result, setResult] = useState<TResult | null>(null);
  const { copiedTarget, copyError, setCopyError, copyText } = useClipboardCopy<
    "link" | "message"
  >();

  const [prevEntityKey, setPrevEntityKey] = useState<string | null>(null);
  const [prevOpen, setPrevOpen] = useState(false);

  if (entityKey !== prevEntityKey || isOpen !== prevOpen) {
    setPrevEntityKey(entityKey);
    setPrevOpen(isOpen);
    if (isOpen) {
      setRecipientPhone(initialPhone);
      setCustomMessage("");
      setExpiresInDays(7);
      setValidationError(null);
      setCopyError(null);
      setResult(null);
    }
  }

  async function generate(openWhatsapp: boolean) {
    setValidationError(null);
    setCopyError(null);
    const trimmedPhone = recipientPhone.trim();

    if (openWhatsapp && !trimmedPhone) {
      setValidationError(missingPhoneMessage);
      return;
    }

    const generated = await onGenerateLink({
      recipient_phone: trimmedPhone || undefined,
      custom_message: customMessage.trim() || undefined,
      expires_in_days: expiresInDays,
    });

    if (!generated) return;
    setResult(generated);

    if (openWhatsapp && generated.whatsapp_url) {
      window.open(generated.whatsapp_url, "_blank", "noopener,noreferrer");
    } else if (!openWhatsapp) {
      await copyText(generated.message_text, "message");
    }
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting) return;
    void generate(true);
  }

  return (
    <ErpSheetModal
      open={isOpen}
      onClose={onClose}
      onExited={onExited}
      returnFocusRef={returnFocusRef}
      title={title}
      titleId={`${phoneFieldId}-modal-title`}
      titleBadge={
        <ErpLockedCodeBadge
          code={documentNumber}
          title="Official document number"
        />
      }
      subtitle={subtitle}
      panelClassName="w-full max-w-xl"
      errorMessage={validationError ?? copyError ?? errorMessage}
      onSubmit={handleSubmit}
      submitting={submitting}
      cancelLabel="Close"
      submitIcon={<MessageCircle className="size-3.5" aria-hidden />}
      submitLabel={submitting ? "Generating..." : "Open WhatsApp"}
      footerLeading={
        <ErpButton
          type="button"
          variant="secondary"
          size="md"
          rounded="xl"
          disabled={submitting}
          onClick={() => void generate(false)}
          className="bg-surface px-3.5"
        >
          <Copy className="size-3.5 text-muted" aria-hidden />
          <span>Copy Message</span>
        </ErpButton>
      }
    >
      <ErpDocumentWhatsappForm<TResult>
        documentNumber={documentNumber}
        recipientName={recipientName}
        recipientLabel={recipientLabel}
        recipientAvatarUrl={recipientAvatarUrl}
        totalAmount={totalAmount}
        amountLabel={amountLabel}
        phoneFieldId={phoneFieldId}
        phoneLabel={phoneLabel}
        expiresFieldId={expiresFieldId}
        messageFieldId={messageFieldId}
        signedUrlInputId={signedUrlInputId}
        messagePlaceholder={messagePlaceholder}
        lastSentAt={lastSentAt}
        lastSentTo={lastSentTo}
        submitting={submitting}
        recipientPhone={recipientPhone}
        onRecipientPhoneChange={(value) => {
          setRecipientPhone(value);
          if (validationError) setValidationError(null);
        }}
        expiresInDays={expiresInDays}
        onExpiresInDaysChange={setExpiresInDays}
        customMessage={customMessage}
        onCustomMessageChange={setCustomMessage}
        result={result}
        copiedTarget={copiedTarget}
        onCopy={(text, target) => void copyText(text, target)}
      />
    </ErpSheetModal>
  );
}
