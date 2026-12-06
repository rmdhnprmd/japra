"use client";

import { ExternalLink } from "lucide-react";
import { ErpCopyButton } from "@/components/erp/shared/ui/ErpCopyButton";
import { cn } from "@/lib/utils";
import { formatDateTimeId } from "@/lib/workspace/formatters";
import { ERP_SPLIT_INPUT_CLASS } from "./ErpSplitCreateShell";
import { ErpExternalLinkButton, ErpInput } from "../forms/ErpFormPrimitives";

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

/**
 * Unboxed hairline-separated section shown after generating a signed PDF link
 * for WhatsApp sharing. Avoids nested-card framing while keeping the URL,
 * message preview, and quick actions scannable.
 */
export function ErpWhatsappLinkResultBox({
  inputId,
  result,
  copiedTarget,
  onCopy,
}: ErpWhatsappLinkResultBoxProps) {
  return (
    <section className="space-y-3.5 py-5 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2 text-xs font-semibold text-ink">
          <span
            className="size-2 rounded-full bg-[var(--tint-ink-mint)]"
            aria-hidden
          />
          Signed PDF Link Ready
        </span>
        <span className="font-mono text-[11px] text-muted tabular-nums">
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
          value={result.signed_pdf_url}
          className={cn(
            ERP_SPLIT_INPUT_CLASS,
            "mt-0 h-9 flex-1 bg-bg/60 text-[11.5px] text-muted",
          )}
        />
        <ErpCopyButton
          copied={copiedTarget === "link"}
          onCopy={() => onCopy(result.signed_pdf_url, "link")}
          label="Copy Link"
          copiedLabel="Copied"
          size="md"
          className="h-9 shrink-0 rounded-xl bg-surface px-3 text-xs"
        />
      </div>

      <pre className="max-h-32 overflow-y-auto whitespace-pre-wrap rounded-xl border border-line/80 bg-bg/55 px-3.5 py-2.5 font-sans text-xs leading-relaxed text-muted">
        {result.message_text}
      </pre>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <ErpCopyButton
          copied={copiedTarget === "message"}
          onCopy={() => onCopy(result.message_text, "message")}
          label="Copy Message + Link"
          copiedLabel="Message Copied"
          size="sm"
          className="rounded-lg bg-surface px-3 text-xs"
        />

        {result.whatsapp_url ? (
          <ErpExternalLinkButton
            href={result.whatsapp_url}
            target="_blank"
            rel="noopener noreferrer"
            variant="primary"
            size="sm"
            rounded="lg"
            className="px-3 text-xs"
          >
            <ExternalLink className="size-3.5" aria-hidden />
            <span>Open WhatsApp Now</span>
          </ErpExternalLinkButton>
        ) : null}
      </div>
    </section>
  );
}
