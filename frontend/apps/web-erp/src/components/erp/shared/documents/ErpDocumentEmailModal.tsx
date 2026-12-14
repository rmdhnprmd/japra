"use client";

import { ExternalLink, Mail, Paperclip } from "lucide-react";
import { useState, type FormEvent, type RefObject } from "react";
import { ErpDocumentShareSummaryCard } from "./ErpDocumentShareSummaryCard";
import {
  ERP_SPLIT_INPUT_CLASS,
  ERP_SPLIT_TEXTAREA_CLASS,
  ErpSplitFormCanvas,
} from "./ErpSplitCreateShell";
import {
  ErpFormField,
  ErpInput,
  ErpTextarea,
} from "../forms/ErpFormPrimitives";
import {
  ErpLockedCodeBadge,
  ErpSheetModal,
} from "../overlays/ErpSheetModal";

export interface ErpDocumentEmailModalProps {
  open: boolean;
  entityKey: string | null;
  ariaLabel: string;
  documentNumber: string;
  title: string;
  subtitle?: string;
  recipientName: string;
  recipientLabel?: string;
  recipientAvatarUrl?: string | null;
  totalAmount: number;
  amountLabel?: string;
  initialEmail: string;
  emailFieldId: string;
  emailLabel: string;
  emailPlaceholder: string;
  emailRequiredMessage: string;
  messageFieldId: string;
  messagePlaceholder: string;
  lastSentAt?: string | null;
  lastSentTo?: string | null;
  submitting: boolean;
  errorMessage: string | null;
  buildMailtoUrl: (recipientEmail: string, customMessage: string) => string;
  onClose: () => void;
  onExited?: () => void;
  returnFocusRef?: RefObject<HTMLElement | null>;
  onSend: (payload: {
    recipient_email: string;
    custom_message?: string;
  }) => Promise<boolean>;
}

/**
 * Shared Quiet-Luxury modal for emailing an ERP document PDF with server
 * delivery and a subtle mailto fallback.
 */
export function ErpDocumentEmailModal({
  open,
  entityKey,
  documentNumber,
  title,
  subtitle = "Attaches the official PDF and records delivery in the audit trail.",
  recipientName,
  recipientLabel,
  recipientAvatarUrl,
  totalAmount,
  amountLabel,
  initialEmail,
  emailFieldId,
  emailLabel,
  emailPlaceholder,
  emailRequiredMessage,
  messageFieldId,
  messagePlaceholder,
  lastSentAt,
  lastSentTo,
  submitting,
  errorMessage,
  buildMailtoUrl,
  onClose,
  onExited,
  returnFocusRef,
  onSend,
}: ErpDocumentEmailModalProps) {
  const isOpen = open && Boolean(entityKey);
  const [recipientEmail, setRecipientEmail] = useState(initialEmail);
  const [customMessage, setCustomMessage] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);

  const [prevEntityKey, setPrevEntityKey] = useState<string | null>(null);
  const [prevOpen, setPrevOpen] = useState(false);

  if (entityKey !== prevEntityKey || isOpen !== prevOpen) {
    setPrevEntityKey(entityKey);
    setPrevOpen(isOpen);
    if (isOpen) {
      setRecipientEmail(initialEmail);
      setCustomMessage("");
      setValidationError(null);
    }
  }

  const trimmedEmail = recipientEmail.trim();
  const mailtoUrl = trimmedEmail
    ? buildMailtoUrl(trimmedEmail, customMessage)
    : null;

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setValidationError(null);
    if (!trimmedEmail) {
      setValidationError(emailRequiredMessage);
      return;
    }

    await onSend({
      recipient_email: trimmedEmail,
      custom_message: customMessage.trim() || undefined,
    });
  }

  return (
    <ErpSheetModal
      open={isOpen}
      onClose={onClose}
      onExited={onExited}
      returnFocusRef={returnFocusRef}
      title={title}
      titleId={`${emailFieldId}-modal-title`}
      titleBadge={
        <ErpLockedCodeBadge
          code={documentNumber}
          title="Official document number"
        />
      }
      subtitle={subtitle}
      panelClassName="w-full max-w-xl"
      errorMessage={validationError ?? errorMessage}
      onSubmit={handleSubmit}
      submitting={submitting}
      submitDisabled={!trimmedEmail}
      submitIcon={<Mail className="size-3.5" aria-hidden />}
      submitLabel={submitting ? "Sending..." : "Send Email"}
      footerLeading={
        mailtoUrl ? (
          <a
            href={mailtoUrl}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted transition hover:text-ink focus-visible:rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <ExternalLink className="size-3.5" aria-hidden />
            <span>Open in Mail App</span>
          </a>
        ) : (
          <span className="text-xs text-muted">
            Enter an email to enable Mail App
          </span>
        )
      }
    >
      <ErpSplitFormCanvas className="px-5 py-5 sm:px-7 sm:py-6 lg:px-7 lg:py-6">
        <ErpDocumentShareSummaryCard
          recipientName={recipientName}
          recipientLabel={recipientLabel}
          recipientAvatarUrl={recipientAvatarUrl}
          totalAmount={totalAmount}
          amountLabel={amountLabel}
          documentNumber={documentNumber}
          attachmentIcon={<Paperclip className="size-3.5 shrink-0" aria-hidden />}
          attachmentNote="Official PDF attached automatically"
          lastSentPrefix="Last sent"
          lastSentAt={lastSentAt}
          lastSentTo={lastSentTo}
        />

        <section className="space-y-4 py-5 first:pt-0 last:pb-0">
          <ErpFormField
            htmlFor={emailFieldId}
            label={emailLabel}
            required
          >
            <ErpInput
              id={emailFieldId}
              name="recipient_email"
              type="email"
              autoComplete="email"
              required
              noMargin
              disabled={submitting}
              value={recipientEmail}
              onChange={(e) => {
                setRecipientEmail(e.target.value);
                if (validationError) setValidationError(null);
              }}
              placeholder={emailPlaceholder}
              className={ERP_SPLIT_INPUT_CLASS}
            />
          </ErpFormField>

          <ErpFormField
            htmlFor={messageFieldId}
            label="Personal Note"
            hint="Optional — included in the email body above the PDF attachment."
          >
            <ErpTextarea
              id={messageFieldId}
              name="custom_message"
              rows={3}
              noMargin
              disabled={submitting}
              value={customMessage}
              onChange={(e) => setCustomMessage(e.target.value)}
              placeholder={messagePlaceholder}
              className={ERP_SPLIT_TEXTAREA_CLASS}
            />
          </ErpFormField>
        </section>
      </ErpSplitFormCanvas>
    </ErpSheetModal>
  );
}
