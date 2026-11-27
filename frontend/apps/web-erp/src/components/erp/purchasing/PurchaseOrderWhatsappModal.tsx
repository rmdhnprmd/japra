"use client";

import type { PurchaseOrderDto } from "@japra/api-contract";
import { Check, Copy, ExternalLink, Link2, MessageCircle } from "lucide-react";
import { useState } from "react";
import { ErpModal } from "@/components/erp/shared/ErpOverlay";
import type {
  CreatePurchaseOrderWhatsappLinkPayload,
  PurchaseOrderWhatsappLinkResult,
} from "@/lib/workspace/workspaceClient";
import { formatDateTimeId, formatIdr } from "@/lib/workspace/formatters";

interface PurchaseOrderWhatsappModalProps {
  open: boolean;
  order: PurchaseOrderDto | null;
  submitting: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onExited?: () => void;
  onGenerateLink: (
    poId: string,
    payload: CreatePurchaseOrderWhatsappLinkPayload,
  ) => Promise<PurchaseOrderWhatsappLinkResult | null>;
}

export function PurchaseOrderWhatsappModal({
  open,
  order,
  submitting,
  errorMessage,
  onClose,
  onExited,
  onGenerateLink,
}: PurchaseOrderWhatsappModalProps) {
  return (
    <ErpModal
      open={open}
      onClose={onClose}
      onExited={onExited}
      panelClassName="w-full max-w-lg"
      ariaLabel={
        order ? `Share Signed PDF PO via WhatsApp · ${order.po_number}` : "Share PO via WhatsApp"
      }
    >
      {order ? (
        <div className="w-full rounded-2xl border border-line bg-surface p-6 shadow-xl">
          <div className="flex items-start justify-between border-b border-line pb-3">
            <div>
              <p className="font-mono text-[11px] font-semibold text-accent">
                {order.po_number}
              </p>
              <h2 className="font-display text-base font-semibold text-ink">
                Share Signed Link PDF via WhatsApp
              </h2>
              <p className="text-[11px] text-muted">
                Include an official digitally signed PDF download link in a WhatsApp message (no paid WhatsApp API required).
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="rounded-lg px-2 py-1 text-xs text-muted hover:bg-surface-2 hover:text-ink disabled:opacity-50"
            >
              Close
            </button>
          </div>

          <PurchaseOrderWhatsappForm
            key={order.id}
            order={order}
            submitting={submitting}
            errorMessage={errorMessage}
            onClose={onClose}
            onGenerateLink={onGenerateLink}
          />
        </div>
      ) : null}
    </ErpModal>
  );
}

function PurchaseOrderWhatsappForm({
  order,
  submitting,
  errorMessage,
  onClose,
  onGenerateLink,
}: {
  order: PurchaseOrderDto;
  submitting: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onGenerateLink: (
    poId: string,
    payload: CreatePurchaseOrderWhatsappLinkPayload,
  ) => Promise<PurchaseOrderWhatsappLinkResult | null>;
}) {
  const [recipientPhone, setRecipientPhone] = useState(order.supplier_phone ?? "");
  const [customMessage, setCustomMessage] = useState("");
  const [expiresInDays, setExpiresInDays] = useState(7);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [result, setResult] = useState<PurchaseOrderWhatsappLinkResult | null>(null);
  const [copiedTarget, setCopiedTarget] = useState<"link" | "message" | null>(null);

  async function generate(openWhatsapp: boolean) {
    setValidationError(null);
    const trimmedPhone = recipientPhone.trim();

    if (openWhatsapp && !trimmedPhone) {
      setValidationError(
        "Enter the supplier's WhatsApp number to open wa.me, or click 'Generate & Copy Message'.",
      );
      return;
    }

    const generated = await onGenerateLink(order.id, {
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

  async function copyText(text: string, target: "link" | "message") {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedTarget(target);
      window.setTimeout(() => {
        setCopiedTarget((prev) => (prev === target ? null : prev));
      }, 2000);
    } catch {
      setValidationError("Automatic copy failed. Copy the text manually.");
    }
  }

  return (
    <div className="mt-4 space-y-4">
      <div className="rounded-xl border border-line bg-bg/70 p-3 text-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="font-medium text-ink">{order.supplier_name ?? "Supplier"}</span>
          <span className="font-mono font-semibold text-accent">
            {formatIdr(order.total_amount)}
          </span>
        </div>
        <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-muted">
          <Link2 className="size-3.5 shrink-0" aria-hidden />
          <span className="font-mono">{order.po_number}.pdf</span>
          <span>· Signed PDF download link (no login required)</span>
        </div>
        {order.last_whatsapp_sent_at ? (
          <p className="mt-1 text-[11px] text-muted">
            Last shared {formatDateTimeId(order.last_whatsapp_sent_at)} to{" "}
            {order.last_whatsapp_sent_to ?? "-"}
          </p>
        ) : null}
      </div>

      {validationError || errorMessage ? (
        <div className="rounded-xl border border-danger-border bg-danger-soft px-3.5 py-2.5 text-xs text-danger-ink">
          {validationError ?? errorMessage}
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-1 sm:col-span-2">
          <label htmlFor="po-wa-phone" className="text-[11px] font-medium text-muted">
            Supplier WhatsApp Number
          </label>
          <input
            id="po-wa-phone"
            name="recipient_phone"
            type="tel"
            autoComplete="tel"
            value={recipientPhone}
            onChange={(e) => setRecipientPhone(e.target.value)}
            placeholder="081234567890 or +6281234567890"
            className="w-full rounded-xl border border-line-strong bg-bg px-3 py-2 text-xs text-ink outline-none focus:border-accent"
          />
        </div>

        <div className="space-y-1">
          <label htmlFor="po-wa-expires" className="text-[11px] font-medium text-muted">
            Link Expiry
          </label>
          <select
            id="po-wa-expires"
            name="expires_in_days"
            value={expiresInDays}
            onChange={(e) => setExpiresInDays(Number(e.target.value))}
            className="w-full rounded-xl border border-line-strong bg-bg px-3 py-2 text-xs text-ink outline-none focus:border-accent"
          >
            <option value={3}>3 Days</option>
            <option value={7}>7 Days</option>
            <option value={14}>14 Days</option>
            <option value={30}>30 Days</option>
          </select>
        </div>
      </div>

      <div className="space-y-1">
        <label htmlFor="po-wa-message" className="text-[11px] font-medium text-muted">
          Additional Message (Optional)
        </label>
        <textarea
          id="po-wa-message"
          name="custom_message"
          rows={2}
          value={customMessage}
          onChange={(e) => setCustomMessage(e.target.value)}
          placeholder="Add delivery notes or confirmation instructions..."
          className="w-full rounded-xl border border-line-strong bg-bg px-3 py-2 text-xs text-ink outline-none focus:border-accent"
        />
      </div>

      {result ? (
        <div className="space-y-2.5 rounded-xl border border-accent/30 bg-bg/90 p-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-ink">Signed PDF Link Ready</span>
            <span className="font-mono text-[10px] text-muted">
              Expires {formatDateTimeId(result.expires_at)}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <input
              id="po-wa-signed-url"
              name="signed_pdf_url"
              aria-label="Signed PDF download link"
              type="text"
              readOnly
              value={result.signed_pdf_url}
              className="w-full rounded-lg border border-line bg-surface px-2.5 py-1.5 font-mono text-[10.5px] text-ink outline-none"
            />
            <button
              type="button"
              onClick={() => copyText(result.signed_pdf_url, "link")}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-line-strong px-2.5 py-1.5 text-[11px] font-medium text-ink hover:bg-surface-2"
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
            </button>
          </div>

          <pre className="max-h-36 overflow-y-auto whitespace-pre-wrap rounded-lg border border-line bg-surface p-2.5 font-sans text-[11px] text-muted">
            {result.message_text}
          </pre>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => copyText(result.message_text, "message")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-line-strong px-2.5 py-1.5 text-[11px] font-medium text-ink hover:bg-surface-2"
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
            </button>

            {result.whatsapp_url ? (
              <a
                href={result.whatsapp_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-[11px] font-semibold text-accent-ink hover:opacity-90"
              >
                <ExternalLink className="size-3" aria-hidden />
                <span>Open WhatsApp Now</span>
              </a>
            ) : null}
          </div>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
        <button
          type="button"
          disabled={submitting}
          onClick={() => generate(false)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-line-strong px-3 py-2 text-xs font-medium text-ink transition hover:bg-surface-2 disabled:opacity-50"
        >
          <Copy className="size-3.5 text-muted" aria-hidden />
          <span>Generate &amp; Copy Message</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="rounded-xl border border-line-strong px-4 py-2 text-xs font-medium text-ink transition hover:bg-surface-2 disabled:opacity-50"
          >
            Close
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => generate(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-accent-ink transition hover:opacity-90 disabled:opacity-50"
          >
            <MessageCircle className="size-3.5" aria-hidden />
            <span>{submitting ? "Generating Link..." : "Generate Link & Open WhatsApp"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
