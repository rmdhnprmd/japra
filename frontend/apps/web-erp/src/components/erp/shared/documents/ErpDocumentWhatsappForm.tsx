"use client";

import { Link2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { ErpDocumentShareSummaryCard } from "./ErpDocumentShareSummaryCard";
import {
  ERP_SPLIT_INPUT_CLASS,
  ERP_SPLIT_TEXTAREA_CLASS,
  ErpSplitFormCanvas,
} from "./ErpSplitCreateShell";
import {
  ErpWhatsappLinkResultBox,
  type WhatsappLinkSharePayload,
} from "./ErpWhatsappLinkResultBox";
import {
  ErpFormField,
  ErpInput,
  ErpTextarea,
} from "../forms/ErpFormPrimitives";
import {
  ErpSegmentedControl,
  type ErpSegmentedOption,
} from "../forms/ErpSegmentedControl";

const WHATSAPP_EXPIRY_OPTIONS: ReadonlyArray<ErpSegmentedOption<number>> = [
  { value: 3, label: "3 Days" },
  { value: 7, label: "7 Days" },
  { value: 14, label: "14 Days" },
  { value: 30, label: "30 Days" },
];

export interface ErpDocumentWhatsappFormFieldsProps<
  TResult extends WhatsappLinkSharePayload = WhatsappLinkSharePayload,
> {
  documentNumber: string;
  recipientName: string;
  recipientLabel?: string;
  recipientAvatarUrl?: string | null;
  totalAmount: number;
  amountLabel?: string;
  phoneFieldId: string;
  phoneLabel: string;
  expiresFieldId: string;
  messageFieldId: string;
  signedUrlInputId: string;
  messagePlaceholder: string;
  lastSentAt?: string | null;
  lastSentTo?: string | null;
  submitting: boolean;
  recipientPhone: string;
  onRecipientPhoneChange: (value: string) => void;
  expiresInDays: number;
  onExpiresInDaysChange: (days: number) => void;
  customMessage: string;
  onCustomMessageChange: (value: string) => void;
  result: TResult | null;
  copiedTarget: "link" | "message" | null;
  onCopy: (text: string, target: "link" | "message") => void;
}

/**
 * Quiet-luxury form canvas inside ErpDocumentWhatsappModal for configuring
 * recipient phone, link expiry, optional note, and inspecting the generated link.
 */
export function ErpDocumentWhatsappForm<
  TResult extends WhatsappLinkSharePayload,
>({
  documentNumber,
  recipientName,
  recipientLabel,
  recipientAvatarUrl,
  totalAmount,
  amountLabel,
  phoneFieldId,
  phoneLabel,
  expiresFieldId,
  messageFieldId,
  signedUrlInputId,
  messagePlaceholder,
  lastSentAt,
  lastSentTo,
  submitting,
  recipientPhone,
  onRecipientPhoneChange,
  expiresInDays,
  onExpiresInDaysChange,
  customMessage,
  onCustomMessageChange,
  result,
  copiedTarget,
  onCopy,
}: ErpDocumentWhatsappFormFieldsProps<TResult>) {
  return (
    <ErpSplitFormCanvas className="px-5 py-5 sm:px-7 sm:py-6 lg:px-7 lg:py-6">
      <ErpDocumentShareSummaryCard
        recipientName={recipientName}
        recipientLabel={recipientLabel}
        recipientAvatarUrl={recipientAvatarUrl}
        totalAmount={totalAmount}
        amountLabel={amountLabel}
        documentNumber={documentNumber}
        attachmentIcon={<Link2 className="size-3.5 shrink-0" aria-hidden />}
        attachmentNote="Signed PDF download link (no login required)"
        lastSentPrefix="Last shared"
        lastSentAt={lastSentAt}
        lastSentTo={lastSentTo}
      />

      <section className="space-y-4 py-5 first:pt-0 last:pb-0">
        <ErpFormField
          htmlFor={phoneFieldId}
          label={phoneLabel}
          hint="Include country code or local prefix (e.g. 0812… or +62812…)."
        >
          <ErpInput
            id={phoneFieldId}
            name="recipient_phone"
            type="tel"
            autoComplete="tel"
            noMargin
            disabled={submitting}
            value={recipientPhone}
            onChange={(e) => onRecipientPhoneChange(e.target.value)}
            placeholder="081234567890 or +6281234567890"
            className={cn(ERP_SPLIT_INPUT_CLASS, "font-mono")}
          />
        </ErpFormField>

        <ErpFormField
          htmlFor={expiresFieldId}
          label="Link Expiry"
          hint="Recipients can download the signed PDF until the link expires."
        >
          <ErpSegmentedControl
            id={expiresFieldId}
            ariaLabel="Signed PDF link expiry"
            options={WHATSAPP_EXPIRY_OPTIONS}
            value={expiresInDays}
            onChange={onExpiresInDaysChange}
            disabled={submitting}
          />
        </ErpFormField>

        <ErpFormField
          htmlFor={messageFieldId}
          label="Personal Note"
          hint="Optional — appended to the WhatsApp message above the PDF link."
        >
          <ErpTextarea
            id={messageFieldId}
            name="custom_message"
            rows={2}
            noMargin
            disabled={submitting}
            value={customMessage}
            onChange={(e) => onCustomMessageChange(e.target.value)}
            placeholder={messagePlaceholder}
            className={ERP_SPLIT_TEXTAREA_CLASS}
          />
        </ErpFormField>
      </section>

      {result ? (
        <ErpWhatsappLinkResultBox
          inputId={signedUrlInputId}
          result={result}
          copiedTarget={copiedTarget}
          onCopy={onCopy}
        />
      ) : null}
    </ErpSplitFormCanvas>
  );
}
