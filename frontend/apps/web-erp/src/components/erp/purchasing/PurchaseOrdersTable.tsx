"use client";

import type { PurchaseOrderDto } from "@japra/api-contract";
import { Mail, MessageCircle, Pencil, PenLine, Printer, XCircle } from "lucide-react";
import { formatDateTimeId, formatIdr } from "@/lib/workspace/formatters";
import { isPurchaseOrderApproved } from "./purchaseOrderShareUtils";

interface PurchaseOrdersTableProps {
  orders: PurchaseOrderDto[];
  isFiltered?: boolean;
  canSubmit: boolean;
  submitting: boolean;
  onEditPo: (order: PurchaseOrderDto) => void;
  onCancelPo: (order: PurchaseOrderDto) => void;
  onPrintPo: (order: PurchaseOrderDto) => void;
  onWhatsappPo: (order: PurchaseOrderDto) => void;
  onEmailPo: (order: PurchaseOrderDto) => void;
  onSubmitPo: (poId: string) => Promise<void>;
}

export function PurchaseOrdersTable({
  orders,
  isFiltered = false,
  canSubmit,
  submitting,
  onEditPo,
  onCancelPo,
  onPrintPo,
  onWhatsappPo,
  onEmailPo,
  onSubmitPo,
}: PurchaseOrdersTableProps) {
  if (orders.length === 0) {
    return (
      <div className="rounded-2xl border border-line bg-surface p-8 text-center text-xs text-muted">
        {isFiltered
          ? "No Purchase Orders match the current filter."
          : "No Purchase Orders found in this scope."}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {orders.map((po) => {
        const subtotal = po.lines.reduce(
          (sum, line) => sum + line.ordered_qty * line.unit_price,
          0,
        );
        const taxAmount = Math.max(0, Math.round((po.total_amount - subtotal) * 100) / 100);
        const isApproved = isPurchaseOrderApproved(po.status);
        const isCancelled = po.status === "CANCELLED";
        const statusBadgeClass =
          isCancelled
            ? "border-danger-border bg-danger-soft text-danger-ink"
            : "border-line bg-bg text-ink";

        return (
          <div key={po.id} className="rounded-2xl border border-line bg-surface p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-mono text-xs font-semibold text-accent">{po.po_number}</p>
                  <span
                    className={`inline-block rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold ${statusBadgeClass}`}
                  >
                    {po.status}
                  </span>
                  {po.creator_signature ? (
                    <span
                      title="PO creator signature attached"
                      className="inline-flex items-center gap-1 rounded-full bg-tint-mint px-2 py-0.5 font-mono text-[9.5px] font-medium text-[var(--tint-ink-mint)]"
                    >
                      <PenLine className="size-2.5" aria-hidden />
                      Creator Signed
                    </span>
                  ) : null}
                  {po.approver_signature ? (
                    <span
                      title="Approver signature attached"
                      className="inline-flex items-center gap-1 rounded-full bg-tint-sky px-2 py-0.5 font-mono text-[9.5px] font-medium text-[var(--tint-ink-sky)]"
                    >
                      <PenLine className="size-2.5" aria-hidden />
                      Approver Signed
                    </span>
                  ) : null}
                </div>
                <p className="mt-0.5 text-xs font-medium text-ink">
                  {po.supplier_name ?? "Supplier"} · {po.branch_name ?? "Branch"}
                </p>
                <p className="text-[11px] text-muted">
                  Created {formatDateTimeId(po.created_at)} by {po.created_by_name ?? "Staff"}
                  {po.approved_by_name ? ` · Approved by ${po.approved_by_name}` : ""}
                  {po.last_emailed_at
                    ? ` · Emailed ${formatDateTimeId(po.last_emailed_at)}${po.last_emailed_to ? ` to ${po.last_emailed_to}` : ""}`
                    : ""}
                  {po.last_whatsapp_sent_at
                    ? ` · WA sent ${formatDateTimeId(po.last_whatsapp_sent_at)}${po.last_whatsapp_sent_to ? ` to ${po.last_whatsapp_sent_to}` : ""}`
                    : ""}
                </p>
              </div>
              <div className="text-right">
                <p className="font-mono text-xs font-semibold text-ink">
                  {formatIdr(po.total_amount)}
                </p>
                {taxAmount > 0 ? (
                  <p className="mt-0.5 font-mono text-[10px] text-muted">
                    Subtotal {formatIdr(subtotal)} + PPN {formatIdr(taxAmount)}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="mt-3 space-y-1 text-xs">
              {po.lines.map((line) => (
                <div key={line.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-bg/60 px-3 py-1.5">
                  <span>
                    <span className="font-mono text-accent">{line.sku}</span> {line.product_name}
                  </span>
                  <span className="font-mono text-[11px] text-muted">
                    Ordered: {line.ordered_qty} {line.uom_name} · Received: {line.received_qty} ·{" "}
                    {formatIdr(line.unit_price)}/unit · Total: {formatIdr(line.line_total)}
                  </span>
                </div>
              ))}
            </div>

            {!isCancelled ? (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line/70 pt-3">
                <div className="flex flex-wrap items-center gap-2">
                  {canSubmit && po.status === "DRAFT" ? (
                    <>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => onEditPo(po)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-line-strong px-3 py-1.5 text-xs font-medium text-ink transition hover:bg-surface-2 disabled:opacity-50"
                      >
                        <Pencil className="size-3.5 text-muted" aria-hidden />
                        <span>Edit Draft</span>
                      </button>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => onCancelPo(po)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-danger-border bg-danger-soft px-3 py-1.5 text-xs font-medium text-danger-ink transition hover:opacity-90 disabled:opacity-50"
                      >
                        <XCircle className="size-3.5" aria-hidden />
                        <span>Cancel Draft</span>
                      </button>
                    </>
                  ) : null}

                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => onPrintPo(po)}
                    title={
                      isApproved
                        ? "Print or save PO as PDF"
                        : "Preview or print with status watermark before approval"
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-line-strong px-3 py-1.5 text-xs font-medium text-ink transition hover:bg-surface-2 disabled:opacity-50"
                  >
                    <Printer className="size-3.5 text-muted" aria-hidden />
                    <span>{isApproved ? "Print / PDF" : "Preview Draft"}</span>
                  </button>

                  {canSubmit ? (
                    <button
                      type="button"
                      disabled={submitting || !isApproved}
                      onClick={() => onWhatsappPo(po)}
                      title={
                        isApproved
                          ? "Generate a signed PO PDF link and share via WhatsApp"
                          : "Available once the PO is APPROVED"
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-line-strong px-3 py-1.5 text-xs font-medium text-ink transition hover:bg-surface-2 disabled:cursor-not-allowed disabled:border-line disabled:text-muted disabled:opacity-50"
                    >
                      <MessageCircle className="size-3.5 text-positive" aria-hidden />
                      <span>WhatsApp</span>
                    </button>
                  ) : null}

                  {canSubmit ? (
                    <button
                      type="button"
                      disabled={submitting || !isApproved}
                      onClick={() => onEmailPo(po)}
                      title={
                        isApproved
                          ? "Send the PO with PDF attachment by email"
                          : "Available once the PO is APPROVED"
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-line-strong px-3 py-1.5 text-xs font-medium text-ink transition hover:bg-surface-2 disabled:cursor-not-allowed disabled:border-line disabled:text-muted disabled:opacity-50"
                    >
                      <Mail className="size-3.5 text-muted" aria-hidden />
                      <span>Email</span>
                    </button>
                  ) : null}
                </div>

                {canSubmit && po.status === "DRAFT" ? (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => onSubmitPo(po.id)}
                    className="rounded-lg bg-accent px-3.5 py-1.5 text-xs font-semibold text-accent-ink transition hover:opacity-90 disabled:opacity-50"
                  >
                    Submit for Approval
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
