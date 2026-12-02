"use client";

import { Check, Copy, ExternalLink } from "lucide-react";
import { formatDateTimeId } from "@/lib/workspace/formatters";
import { ErpButton, ErpExternalLinkButton, ErpInput } from "../forms/ErpFormPrimitives";

export interface WhatsappLinkSharePayload {
  signed_pdf_url: string;
  expires_at: string;
  whatsapp_url: string | null;
  message_text: string;
}

interface ErpWhatsappLinkResultBoxProps {
  inputId: string;
  result: WhatsappLinkSharePayload;
  copiedTarget: "link" | "message" | null;
  onCopy: (text: string, target: "link" | "message") => void;
}

export function ErpWhatsappLinkResultBox({
  inputId,
  result,
  copiedTarget,
  onCopy,
}: ErpWhatsappLinkResultBoxProps) {
  return (
    <div className="space-y-2.5 rounded-xl border border-accent/30 bg-bg/90 p-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold text-ink">Signed PDF Link Ready</span>
        <span className="font-mono text-[10px] text-muted">
          Expires {formatDateTimeId(result.expires_at)}
        </span>
      </div>

      <div className="flex items-center gap-2">
        <ErpInput
          id={inputId}
          name="signed_pdf_url"
          aria-label="Signed PDF download link"
          type="text"
          readOnly
          noMargin
          mono
          sizeVariant="compact"
          value={result.signed_pdf_url}
          className="border-line bg-surface text-[10.5px]"
        />
        <ErpButton
          variant="secondary"
          size="sm"
          onClick={() => onCopy(result.signed_pdf_url, "link")}
          className="shrink-0 bg-transparent px-2.5 text-[11px]"
        >
          {copiedTarget === "link" ? (
            <>
              <Check className="size-3 text-positive" aria-hidden />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="size-3" aria-hidden />
              <span>Copy Link</span>
            </>
          )}
        </ErpButton>
      </div>

      <pre className="max-h-36 overflow-y-auto whitespace-pre-wrap rounded-lg border border-line bg-surface p-2.5 font-sans text-[11px] text-muted">
        {result.message_text}
      </pre>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <ErpButton
          variant="secondary"
          size="sm"
          onClick={() => onCopy(result.message_text, "message")}
          className="bg-transparent px-2.5 text-[11px]"
        >
          {copiedTarget === "message" ? (
            <>
              <Check className="size-3 text-positive" aria-hidden />
              <span>Message Copied</span>
            </>
          ) : (
            <>
              <Copy className="size-3" aria-hidden />
              <span>Copy Message + Link</span>
            </>
          )}
        </ErpButton>

        {result.whatsapp_url ? (
          <ErpExternalLinkButton
            href={result.whatsapp_url}
            target="_blank"
            rel="noopener noreferrer"
            variant="primary"
            size="sm"
            rounded="lg"
            className="text-[11px]"
          >
            <ExternalLink className="size-3" aria-hidden />
            <span>Open WhatsApp Now</span>
          </ErpExternalLinkButton>
        ) : null}
      </div>
    </div>
  );
}
