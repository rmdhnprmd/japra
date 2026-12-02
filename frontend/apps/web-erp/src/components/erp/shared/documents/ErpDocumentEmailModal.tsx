"use client";

import { ExternalLink, Mail, Paperclip } from "lucide-react";
import { useState, type FormEvent } from "react";
import { ErpDocumentShareSummaryCard } from "./ErpDocumentShareSummaryCard";
import {
  ErpExternalLinkButton,
  ErpFormField,
  ErpInput,
  ErpTextarea,
} from "../forms/ErpFormPrimitives";
import { ErpModalError, ErpModalFooter, ErpModalFrame } from "../overlays/ErpModalFrame";
import { ErpModal } from "../overlays/ErpOverlay";

export interface ErpDocumentEmailModalProps {
  open: boolean;
  entityKey: string | null;
  ariaLabel: string;
  documentNumber: string;
  title: string;
  subtitle?: string;
  recipientName: string;
  totalAmount: number;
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
  onSend: (payload: { recipient_email: string; custom_message?: string }) => Promise<boolean>;
}

/**
 * Shared modal for emailing an ERP document PDF with server delivery and mailto fallback.
 */
export function ErpDocumentEmailModal({
  open,
  entityKey,
  ariaLabel,
  documentNumber,
  title,
  subtitle = "Sends the official PDF attachment from the server and logs delivery in the audit trail.",
  onClose,
  onExited,
  submitting,
  ...formProps
}: ErpDocumentEmailModalProps) {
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
          <ErpDocumentEmailForm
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

function ErpDocumentEmailForm({
  documentNumber,
  recipientName,
  totalAmount,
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
  onSend,
}: Omit<
  ErpDocumentEmailModalProps,
  "open" | "entityKey" | "ariaLabel" | "title" | "subtitle" | "onExited"
>) {
  const [recipientEmail, setRecipientEmail] = useState(initialEmail);
  const [customMessage, setCustomMessage] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);

  const trimmedEmail = recipientEmail.trim();
  const mailtoUrl = trimmedEmail ? buildMailtoUrl(trimmedEmail, customMessage) : null;

  async function handleSubmit(e: FormEvent) {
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
    <form onSubmit={handleSubmit} className="mt-4 space-y-4">
      <ErpDocumentShareSummaryCard
        recipientName={recipientName}
        totalAmount={totalAmount}
        documentNumber={documentNumber}
        attachmentIcon={<Paperclip className="size-3.5 shrink-0" aria-hidden />}
        attachmentNote="Official PDF attached automatically"
        lastSentPrefix="Last sent"
        lastSentAt={lastSentAt}
        lastSentTo={lastSentTo}
      />

      <ErpModalError message={validationError ?? errorMessage} />

      <ErpFormField
        htmlFor={emailFieldId}
        label={emailLabel}
        required
        size="compact"
        labelTone="muted"
      >
        <ErpInput
          id={emailFieldId}
          name="recipient_email"
          type="email"
          autoComplete="email"
          required
          rounded="xl"
          value={recipientEmail}
          onChange={(e) => setRecipientEmail(e.target.value)}
          placeholder={emailPlaceholder}
        />
      </ErpFormField>

      <ErpFormField
        htmlFor={messageFieldId}
        label="Additional Message (Optional)"
        size="compact"
        labelTone="muted"
      >
        <ErpTextarea
          id={messageFieldId}
          name="custom_message"
          rows={3}
          rounded="xl"
          value={customMessage}
          onChange={(e) => setCustomMessage(e.target.value)}
          placeholder={messagePlaceholder}
        />
      </ErpFormField>

      <ErpModalFooter
        buttonRounded="xl"
        className="pt-4"
        onCancel={onClose}
        submitting={submitting}
        submitIcon={<Mail className="size-3.5" aria-hidden />}
        submitLabel={submitting ? "Sending..." : "Send Official Email"}
        leading={
          mailtoUrl ? (
            <ErpExternalLinkButton
              href={mailtoUrl}
              variant="secondary"
              size="md"
              rounded="xl"
              className="bg-transparent px-3 text-muted hover:border-line-strong hover:text-ink"
            >
              <ExternalLink className="size-3.5" aria-hidden />
              <span>Open Mail App (mailto:)</span>
            </ErpExternalLinkButton>
          ) : (
            <span className="text-[11px] text-muted">Enter an email address to use mailto:</span>
          )
        }
      />
    </form>
  );
}
