"use client";

import type { PurchaseOrderDto } from "@japra/api-contract";
import { ExternalLink, Mail, Paperclip } from "lucide-react";
import { useState } from "react";
import { ErpModal } from "@/components/erp/shared/ErpOverlay";
import type { SendPurchaseOrderEmailPayload } from "@/lib/workspace/workspaceClient";
import { formatDateTimeId, formatIdr } from "@/lib/workspace/formatters";
import { buildMailtoShareUrl } from "./purchaseOrderShareUtils";

interface PurchaseOrderEmailModalProps {
  open: boolean;
  order: PurchaseOrderDto | null;
  tenantName: string;
  submitting: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onExited?: () => void;
  onSend: (poId: string, payload: SendPurchaseOrderEmailPayload) => Promise<boolean>;
}

export function PurchaseOrderEmailModal({
  open,
  order,
  tenantName,
  submitting,
  errorMessage,
  onClose,
  onExited,
  onSend,
}: PurchaseOrderEmailModalProps) {
  return (
    <ErpModal
      open={open}
      onClose={onClose}
      onExited={onExited}
      panelClassName="w-full max-w-lg"
      ariaLabel={order ? `Email Purchase Order · ${order.po_number}` : "Email Purchase Order"}
    >
      {order ? (
        <div className="w-full rounded-2xl border border-line bg-surface p-6 shadow-xl">
          <div className="flex items-start justify-between border-b border-line pb-3">
            <div>
              <p className="font-mono text-[11px] font-semibold text-accent">
                {order.po_number}
              </p>
              <h2 className="font-display text-base font-semibold text-ink">
                Send Purchase Order by Email
              </h2>
              <p className="text-[11px] text-muted">
                Sends the official PDF attachment from the server and logs delivery in the audit trail.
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

          <PurchaseOrderEmailForm
            key={`${order.id}-${order.last_emailed_at ?? ""}`}
            order={order}
            tenantName={tenantName}
            submitting={submitting}
            errorMessage={errorMessage}
            onClose={onClose}
            onSend={onSend}
          />
        </div>
      ) : null}
    </ErpModal>
  );
}

function PurchaseOrderEmailForm({
  order,
  tenantName,
  submitting,
  errorMessage,
  onClose,
  onSend,
}: {
  order: PurchaseOrderDto;
  tenantName: string;
  submitting: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onSend: (poId: string, payload: SendPurchaseOrderEmailPayload) => Promise<boolean>;
}) {
  const [recipientEmail, setRecipientEmail] = useState(order.supplier_email ?? "");
  const [customMessage, setCustomMessage] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);

  const trimmedEmail = recipientEmail.trim();
  const mailtoUrl = trimmedEmail
    ? buildMailtoShareUrl(trimmedEmail, order, tenantName, customMessage)
    : null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setValidationError(null);
    if (!trimmedEmail) {
      setValidationError("Supplier email address is required.");
      return;
    }

    await onSend(order.id, {
      recipient_email: trimmedEmail,
      custom_message: customMessage.trim() || undefined,
    });
  }

  return (
    <form onSubmit={handleSubmit} className="mt-4 space-y-4">
      <div className="rounded-xl border border-line bg-bg/70 p-3 text-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="font-medium text-ink">{order.supplier_name ?? "Supplier"}</span>
          <span className="font-mono font-semibold text-accent">{formatIdr(order.total_amount)}</span>
        </div>
        <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-muted">
          <Paperclip className="size-3.5 shrink-0" aria-hidden />
          <span className="font-mono">{order.po_number}.pdf</span>
          <span>· Official PDF attached automatically</span>
        </div>
        {order.last_emailed_at ? (
          <p className="mt-1 text-[11px] text-muted">
            Last sent {formatDateTimeId(order.last_emailed_at)} to {order.last_emailed_to ?? "-"}
          </p>
        ) : null}
      </div>

      {validationError || errorMessage ? (
        <div className="rounded-xl border border-danger-border bg-danger-soft px-3.5 py-2.5 text-xs text-danger-ink">
          {validationError ?? errorMessage}
        </div>
      ) : null}

      <div className="space-y-1">
        <label htmlFor="po-email-recipient" className="text-[11px] font-medium text-muted">
          Supplier Email *
        </label>
        <input
          id="po-email-recipient"
          name="recipient_email"
          type="email"
          autoComplete="email"
          required
          value={recipientEmail}
          onChange={(e) => setRecipientEmail(e.target.value)}
          placeholder="purchasing@supplier.co.id"
          className="w-full rounded-xl border border-line-strong bg-bg px-3 py-2 text-xs text-ink outline-none focus:border-accent"
        />
      </div>

      <div className="space-y-1">
        <label htmlFor="po-email-message" className="text-[11px] font-medium text-muted">
          Additional Message (Optional)
        </label>
        <textarea
          id="po-email-message"
          name="custom_message"
          rows={3}
          value={customMessage}
          onChange={(e) => setCustomMessage(e.target.value)}
          placeholder="Add delivery notes or confirmation instructions..."
          className="w-full rounded-xl border border-line-strong bg-bg px-3 py-2 text-xs text-ink outline-none focus:border-accent"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
        {mailtoUrl ? (
          <a
            href={mailtoUrl}
            className="inline-flex items-center gap-1.5 rounded-xl border border-line-strong px-3 py-2 text-xs font-medium text-muted transition hover:bg-surface-2 hover:text-ink"
          >
            <ExternalLink className="size-3.5" aria-hidden />
            <span>Open Mail App (mailto:)</span>
          </a>
        ) : (
          <span className="text-[11px] text-muted">Enter an email address to use mailto:</span>
        )}

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="rounded-xl border border-line-strong px-4 py-2 text-xs font-medium text-ink transition hover:bg-surface-2 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-accent-ink transition hover:opacity-90 disabled:opacity-50"
          >
            <Mail className="size-3.5" aria-hidden />
            <span>{submitting ? "Sending..." : "Send Official Email"}</span>
          </button>
        </div>
      </div>
    </form>
  );
}
