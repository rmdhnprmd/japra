"use client";

import { Copy, Link2, MessageCircle } from "lucide-react";
import { useState } from "react";
import { ErpDocumentShareSummaryCard } from "./ErpDocumentShareSummaryCard";
import {
  ErpButton,
  ErpFormField,
  ErpInput,
  ErpSelect,
  ErpTextarea,
} from "../forms/ErpFormPrimitives";
import { ErpModalError, ErpModalFooter } from "../overlays/ErpModalFrame";
import {
  ErpWhatsappLinkResultBox,
  type WhatsappLinkSharePayload,
} from "./ErpWhatsappLinkResultBox";
import { useClipboardCopy } from "@/components/shared/useClipboardCopy";

export interface ErpDocumentWhatsappFormProps<
  TResult extends WhatsappLinkSharePayload = WhatsappLinkSharePayload,
> {
  documentNumber: string;
  recipientName: string;
  totalAmount: number;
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
  onGenerateLink: (payload: {
    recipient_phone?: string;
    custom_message?: string;
    expires_in_days: number;
  }) => Promise<TResult | null>;
}

/**
 * Form body inside ErpDocumentWhatsappModal for generating and sharing signed PDF links.
 */
export function ErpDocumentWhatsappForm<TResult extends WhatsappLinkSharePayload>({
  documentNumber,
  recipientName,
  totalAmount,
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
  onGenerateLink,
}: ErpDocumentWhatsappFormProps<TResult>) {
  const [recipientPhone, setRecipientPhone] = useState(initialPhone);
  const [customMessage, setCustomMessage] = useState("");
  const [expiresInDays, setExpiresInDays] = useState(7);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [result, setResult] = useState<TResult | null>(null);
  const { copiedTarget, copyError, setCopyError, copyText } = useClipboardCopy<"link" | "message">();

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

  return (
    <div className="mt-4 space-y-4">
      <ErpDocumentShareSummaryCard
        recipientName={recipientName}
        totalAmount={totalAmount}
        documentNumber={documentNumber}
        attachmentIcon={<Link2 className="size-3.5 shrink-0" aria-hidden />}
        attachmentNote="Signed PDF download link (no login required)"
        lastSentPrefix="Last shared"
        lastSentAt={lastSentAt}
        lastSentTo={lastSentTo}
      />

      <ErpModalError message={validationError ?? copyError ?? errorMessage} />

      <div className="grid gap-3 sm:grid-cols-3">
        <ErpFormField
          htmlFor={phoneFieldId}
          label={phoneLabel}
          size="compact"
          labelTone="muted"
          className="sm:col-span-2"
        >
          <ErpInput
            id={phoneFieldId}
            name="recipient_phone"
            type="tel"
            autoComplete="tel"
            rounded="xl"
            value={recipientPhone}
            onChange={(e) => setRecipientPhone(e.target.value)}
            placeholder="081234567890 or +6281234567890"
          />
        </ErpFormField>

        <ErpFormField
          htmlFor={expiresFieldId}
          label="Link Expiry"
          size="compact"
          labelTone="muted"
        >
          <ErpSelect
            id={expiresFieldId}
            name="expires_in_days"
            rounded="xl"
            value={expiresInDays}
            onChange={(e) => setExpiresInDays(Number(e.target.value))}
          >
            <option value={3}>3 Days</option>
            <option value={7}>7 Days</option>
            <option value={14}>14 Days</option>
            <option value={30}>30 Days</option>
          </ErpSelect>
        </ErpFormField>
      </div>

      <ErpFormField
        htmlFor={messageFieldId}
        label="Additional Message (Optional)"
        size="compact"
        labelTone="muted"
      >
        <ErpTextarea
          id={messageFieldId}
          name="custom_message"
          rows={2}
          rounded="xl"
          value={customMessage}
          onChange={(e) => setCustomMessage(e.target.value)}
          placeholder={messagePlaceholder}
        />
      </ErpFormField>

      {result ? (
        <ErpWhatsappLinkResultBox
          inputId={signedUrlInputId}
          result={result}
          copiedTarget={copiedTarget}
          onCopy={(text, target) => void copyText(text, target)}
        />
      ) : null}

      <ErpModalFooter
        buttonRounded="xl"
        className="pt-4"
        onCancel={onClose}
        cancelLabel="Close"
        submitting={submitting}
        submitType="button"
        onSubmitClick={() => void generate(true)}
        submitIcon={<MessageCircle className="size-3.5" aria-hidden />}
        submitLabel={submitting ? "Generating Link..." : "Generate Link & Open WhatsApp"}
        leading={
          <ErpButton
            variant="secondary"
            rounded="xl"
            disabled={submitting}
            onClick={() => void generate(false)}
          >
            <Copy className="size-3.5 text-muted" aria-hidden />
            <span>Generate &amp; Copy Message</span>
          </ErpButton>
        }
      />
    </div>
  );
}
