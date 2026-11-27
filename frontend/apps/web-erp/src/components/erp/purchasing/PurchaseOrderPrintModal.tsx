"use client";

import type { PurchaseOrderDto } from "@japra/api-contract";
import { AlertTriangle, Download, Printer } from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ErpModal } from "@/components/erp/shared/ErpOverlay";
import { downloadPurchaseOrderPdf } from "@/lib/workspace/workspaceClient";
import { formatDateId, formatDateTimeId, formatIdr } from "@/lib/workspace/formatters";
import { isPurchaseOrderApproved } from "./purchaseOrderShareUtils";

interface PurchaseOrderPrintModalProps {
  open: boolean;
  order: PurchaseOrderDto | null;
  tenantName: string;
  onClose: () => void;
  onExited?: () => void;
}

function resolveWatermark(status: string): string | null {
  switch (status) {
    case "DRAFT":
      return "DRAFT";
    case "PENDING_APPROVAL":
      return "PENDING APPROVAL";
    case "CANCELLED":
      return "CANCELLED";
    default:
      return null;
  }
}

function resolveMonogram(name: string): string {
  const clean = name.replace(/^(PT|CV|UD|PD)\.?\s+/i, "").trim();
  const letters = clean
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("")
    .slice(0, 2);
  return letters || "JP";
}

function formatUserWithRole(
  name: string | null | undefined,
  roleLabel: string | null | undefined,
  fallback: string,
): string {
  const cleanName = name?.trim() ?? "";
  if (!cleanName) return fallback;
  const cleanRole = roleLabel?.trim() ?? "";
  if (!cleanRole) return cleanName;
  const escapedRole = cleanRole.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const stripped = cleanName
    .replace(new RegExp(`^${escapedRole}(?:\\s*[-–—:]\\s*|\\s+)`, "i"), "")
    .trim();
  if (cleanName.toLowerCase() === cleanRole.toLowerCase() || !stripped) {
    return cleanRole;
  }
  return `${cleanRole} - ${stripped}`;
}

function resolveStatusTone(status: string): {
  badge: string;
  dot: string;
} {
  switch (status) {
    case "APPROVED":
    case "COMPLETED":
    case "PARTIAL_RECEIVED":
      return {
        badge: "border-emerald-300 bg-emerald-50 text-emerald-800",
        dot: "bg-emerald-600",
      };
    case "PENDING_APPROVAL":
      return {
        badge: "border-amber-300 bg-amber-50 text-amber-800",
        dot: "bg-amber-600",
      };
    case "CANCELLED":
      return {
        badge: "border-rose-300 bg-rose-50 text-rose-800",
        dot: "bg-rose-600",
      };
    default:
      return {
        badge: "border-zinc-300 bg-zinc-100 text-zinc-800",
        dot: "bg-zinc-600",
      };
  }
}

function PurchaseOrderPrintDocument({
  order,
  tenantName,
}: {
  order: PurchaseOrderDto;
  tenantName: string;
}) {
  const subtotal = order.lines.reduce(
    (sum, line) => sum + line.ordered_qty * line.unit_price,
    0,
  );
  const taxAmount = Math.max(0, Math.round((order.total_amount - subtotal) * 100) / 100);
  const watermark = resolveWatermark(order.status);
  const monogram = resolveMonogram(tenantName);
  const statusTone = resolveStatusTone(order.status);
  const branchLabel = `${order.branch_name ?? "Branch Office"}${order.branch_code ? ` (${order.branch_code})` : ""}`;
  const preparedByTerms = formatUserWithRole(
    order.created_by_name,
    order.created_by_role_label,
    "Staff",
  );
  const preparedBySignature = formatUserWithRole(
    order.created_by_name,
    order.created_by_role_label,
    "Purchasing Staff",
  );
  const approvedByDisplay = formatUserWithRole(
    order.approved_by_name,
    order.approved_by_role_label,
    isPurchaseOrderApproved(order.status) ? "-" : "Pending Approval",
  );

  return (
    <div className="relative overflow-hidden rounded-xl border border-zinc-300 bg-white text-zinc-900 shadow-sm print:rounded-none print:border-0 print:shadow-none">
      {/* Top Executive Brand Accent Strip */}
      <div className="h-2 w-full bg-[#29215c]" />
      <div className="h-0.5 w-full bg-[#6354c7]" />

      {watermark ? (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 flex items-center justify-center select-none"
        >
          <span className="rotate-[-28deg] font-display text-6xl font-bold tracking-[0.2em] text-zinc-200/80 uppercase">
            {watermark}
          </span>
        </div>
      ) : null}

      <div className="relative space-y-5 p-8 print:px-[14mm] print:pt-[10mm] print:pb-[12mm]">
        {/* Header: Monogram + Company Info (Left) & Document Title + Status Badge (Right) */}
        <div className="flex flex-wrap items-start justify-between gap-4 print:flex-nowrap">
          <div className="flex items-start gap-3.5">
            <div className="flex size-11 shrink-0 items-center justify-center rounded-lg border border-[#423885] bg-[#29215c] font-mono text-sm font-bold tracking-wider text-white shadow-xs">
              {monogram}
            </div>
            <div className="space-y-0.5">
              <p className="font-mono text-[10px] font-bold tracking-[0.16em] text-[#6354c7] uppercase">
                Commercial Procurement
              </p>
              <h2 className="text-lg font-bold tracking-tight text-zinc-950">
                {tenantName}
              </h2>
              <p className="text-xs font-semibold text-zinc-700">{branchLabel}</p>
              {order.branch_address ? (
                <p className="max-w-sm text-[11px] text-zinc-500">{order.branch_address}</p>
              ) : null}
              {order.branch_phone ? (
                <p className="font-mono text-[11px] text-zinc-500">Tel: {order.branch_phone}</p>
              ) : null}
            </div>
          </div>

          <div className="text-right">
            <p className="font-display text-xl font-extrabold tracking-tight text-[#29215c] uppercase">
              Purchase Order
            </p>
            <p className="mt-0.5 font-mono text-sm font-bold text-zinc-950">
              {order.po_number}
            </p>
            <div className="mt-1.5 flex justify-end">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-bold ${statusTone.badge}`}
              >
                <span className={`size-1.5 rounded-full ${statusTone.dot}`} />
                <span>Status: {order.status}</span>
              </span>
            </div>
          </div>
        </div>

        {/* 4-Column Quick Metadata Strip */}
        <div className="grid grid-cols-2 divide-y divide-zinc-200 rounded-lg border border-zinc-200 bg-zinc-100/80 sm:grid-cols-4 sm:divide-x sm:divide-y-0 print:break-inside-avoid print:grid-cols-4 print:divide-x print:divide-y-0">
          <div className="px-3.5 py-2">
            <p className="font-mono text-[9.5px] font-bold tracking-wider text-zinc-500 uppercase">
              PO Number
            </p>
            <p className="mt-0.5 font-mono text-xs font-bold text-zinc-900">
              {order.po_number}
            </p>
          </div>
          <div className="px-3.5 py-2">
            <p className="font-mono text-[9.5px] font-bold tracking-wider text-zinc-500 uppercase">
              Issue Date
            </p>
            <p className="mt-0.5 text-xs font-semibold text-zinc-900">
              {formatDateTimeId(order.created_at)}
            </p>
          </div>
          <div className="px-3.5 py-2">
            <p className="font-mono text-[9.5px] font-bold tracking-wider text-zinc-500 uppercase">
              Target Delivery
            </p>
            <p className="mt-0.5 text-xs font-semibold text-zinc-900">
              {order.expected_delivery_date
                ? formatDateId(order.expected_delivery_date)
                : "As Scheduled"}
            </p>
          </div>
          <div className="px-3.5 py-2">
            <p className="font-mono text-[9.5px] font-bold tracking-wider text-zinc-500 uppercase">
              Payment Terms
            </p>
            <p className="mt-0.5 text-xs font-semibold text-zinc-900">
              Net {order.supplier_payment_terms_days ?? 30} Days
            </p>
          </div>
        </div>

        {/* Side-by-Side Bento Cards: VENDOR / SUPPLIER & TERMS & AUTHORIZATION */}
        <div className="grid gap-3.5 sm:grid-cols-2 print:break-inside-avoid print:grid-cols-2">
          <div className="overflow-hidden rounded-lg border border-zinc-200 bg-zinc-50/60">
            <div className="flex items-center gap-2 border-b border-zinc-200 bg-zinc-100/90 px-3.5 py-1.5">
              <span className="h-2.5 w-1 rounded-xs bg-[#6354c7]" />
              <p className="font-mono text-[10px] font-bold tracking-wider text-zinc-700 uppercase">
                Vendor / Supplier
              </p>
            </div>
            <div className="space-y-1 p-3.5 text-xs text-zinc-700">
              <p className="text-sm font-bold text-zinc-950">
                {order.supplier_name ?? "Supplier"}
                {order.supplier_code ? ` [${order.supplier_code}]` : ""}
              </p>
              <p>Email: {order.supplier_email || "-"}</p>
              <p>Phone / WA: {order.supplier_phone || "-"}</p>
              <p className="font-mono">NPWP: {order.supplier_npwp || "-"}</p>
            </div>
          </div>

          <div className="overflow-hidden rounded-lg border border-zinc-200 bg-zinc-50/60">
            <div className="flex items-center gap-2 border-b border-zinc-200 bg-zinc-100/90 px-3.5 py-1.5">
              <span className="h-2.5 w-1 rounded-xs bg-[#6354c7]" />
              <p className="font-mono text-[10px] font-bold tracking-wider text-zinc-700 uppercase">
                Terms &amp; Authorization
              </p>
            </div>
            <div className="space-y-1 p-3.5 text-xs text-zinc-700">
              <p className="font-bold text-zinc-950">Ship To: {branchLabel}</p>
              <p>Payment Terms: Net {order.supplier_payment_terms_days ?? 30} days</p>
              <p>
                Prepared By:{" "}
                <span className="font-medium text-zinc-900">
                  {preparedByTerms}
                </span>
              </p>
              <p>
                Approved By:{" "}
                <span className="font-medium text-zinc-900">
                  {approvedByDisplay}
                </span>
              </p>
            </div>
          </div>
        </div>

        {/* Line Items Table */}
        <div className="overflow-hidden rounded-lg border border-zinc-200">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="bg-[#262347] text-[10.5px] font-bold tracking-wider text-white uppercase">
                <th className="px-3 py-2.5">No</th>
                <th className="px-3 py-2.5">SKU / Item Description</th>
                <th className="px-3 py-2.5 text-right">Qty</th>
                <th className="px-3 py-2.5 text-right">Unit Price</th>
                <th className="px-3 py-2.5 text-right">PPN</th>
                <th className="px-3 py-2.5 text-right">Line Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 [&_tr]:break-inside-avoid">
              {order.lines.map((line, index) => (
                <tr
                  key={line.id}
                  className={index % 2 === 1 ? "bg-zinc-50/80" : "bg-white"}
                >
                  <td className="px-3 py-2.5 align-top font-mono font-bold text-zinc-500">
                    {String(index + 1).padStart(2, "0")}
                  </td>
                  <td className="px-3 py-2.5 align-top">
                    <p className="font-semibold text-zinc-950">
                      {line.product_name ?? "Item"}
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] text-[#5b4eb8]">
                      SKU: [{line.sku ?? "-"}]
                    </p>
                  </td>
                  <td className="px-3 py-2.5 align-top text-right font-mono font-semibold text-zinc-800">
                    {line.ordered_qty} {line.uom_name}
                  </td>
                  <td className="px-3 py-2.5 align-top text-right font-mono text-zinc-800">
                    {formatIdr(line.unit_price)}
                  </td>
                  <td className="px-3 py-2.5 align-top text-right font-mono text-zinc-600">
                    {Math.round(line.tax_rate * 100)}%
                  </td>
                  <td className="px-3 py-2.5 align-top text-right font-mono font-bold text-zinc-950">
                    {formatIdr(line.line_total)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Notes Box & Financial Summary Card (2-column grid matching Vendor & Signature cards) */}
        <div className="grid gap-3.5 sm:grid-cols-2 print:break-inside-avoid print:grid-cols-2">
          <div className="overflow-hidden rounded-lg border border-zinc-200 bg-white">
            <div className="flex items-center gap-2 border-b border-zinc-200 bg-zinc-100/90 px-3.5 py-1.5">
              <span className="h-2.5 w-1 rounded-xs bg-[#6354c7]" />
              <p className="font-mono text-[10px] font-bold tracking-wider text-zinc-700 uppercase">
                Notes &amp; Delivery Instructions
              </p>
            </div>
            <div className="p-3.5">
              <p className="text-xs whitespace-pre-wrap text-zinc-700">
                {order.notes?.trim() ||
                  "No additional notes. Please attach original invoice and delivery order upon goods receipt."}
              </p>
            </div>
          </div>

          <div className="flex flex-col justify-between overflow-hidden rounded-lg border border-zinc-200 bg-white text-xs">
            <div className="space-y-2 p-3.5">
              <div className="flex justify-between text-zinc-600">
                <span>Subtotal</span>
                <span className="font-mono font-semibold text-zinc-900">
                  {formatIdr(subtotal)}
                </span>
              </div>
              <div className="flex justify-between text-zinc-600">
                <span>PPN / Tax</span>
                <span className="font-mono font-semibold text-zinc-900">
                  {formatIdr(taxAmount)}
                </span>
              </div>
            </div>
            <div className="flex items-center justify-between border-t border-indigo-200 bg-indigo-50/80 px-3.5 py-2.5 text-sm font-extrabold text-[#29215c]">
              <span>GRAND TOTAL</span>
              <span className="font-mono">{formatIdr(order.total_amount)}</span>
            </div>
          </div>
        </div>

        {/* Framed Signature & Authorization Cards */}
        <div className="grid gap-3.5 sm:grid-cols-2 print:break-inside-avoid print:grid-cols-2">
          <div className="overflow-hidden rounded-lg border border-zinc-200 bg-white text-center text-xs">
            <div className="border-b border-zinc-200 bg-zinc-100/90 px-3.5 py-1.5">
              <p className="font-mono text-[10px] font-bold tracking-wider text-zinc-600 uppercase">
                Prepared By
              </p>
            </div>
            <div className="p-3.5">
              <div className="mx-auto mb-2 flex h-14 w-48 items-end justify-center border-b border-zinc-300 pb-1">
                {order.creator_signature ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={order.creator_signature}
                    alt={`Signature of ${preparedBySignature}`}
                    className="max-h-12 max-w-full object-contain"
                  />
                ) : null}
              </div>
              <p className="font-bold text-zinc-900">
                {preparedBySignature}
              </p>
              <p className="mt-0.5 font-mono text-[10px] text-zinc-500">
                {order.creator_signed_at
                  ? `Digitally Signed | ${formatDateTimeId(order.creator_signed_at)}`
                  : "Purchasing Authorization"}
              </p>
            </div>
          </div>

          <div className="overflow-hidden rounded-lg border border-zinc-200 bg-white text-center text-xs">
            <div className="border-b border-zinc-200 bg-zinc-100/90 px-3.5 py-1.5">
              <p className="font-mono text-[10px] font-bold tracking-wider text-zinc-600 uppercase">
                Authorized &amp; Approved By
              </p>
            </div>
            <div className="p-3.5">
              <div className="mx-auto mb-2 flex h-14 w-48 items-end justify-center border-b border-zinc-300 pb-1">
                {order.approver_signature ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={order.approver_signature}
                    alt={`Signature of ${approvedByDisplay}`}
                    className="max-h-12 max-w-full object-contain"
                  />
                ) : null}
              </div>
              <p className="font-bold text-zinc-900">
                {approvedByDisplay}
              </p>
              <p className="mt-0.5 font-mono text-[10px] text-zinc-500">
                {order.approved_at
                  ? `Approved | ${formatDateTimeId(order.approved_at)}`
                  : "Management Approval"}
              </p>
            </div>
          </div>
        </div>

        {/* Document Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200 pt-3 font-mono text-[10px] text-zinc-400">
          <span>
            {tenantName} | Official Purchase Order {order.po_number}
          </span>
          <span>Generated by JapraERP</span>
        </div>
      </div>
    </div>
  );
}

export function PurchaseOrderPrintModal({
  open,
  order,
  tenantName,
  onClose,
  onExited,
}: PurchaseOrderPrintModalProps) {
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [portalRoot] = useState<HTMLDivElement | null>(() => {
    if (typeof document === "undefined") return null;
    const node = document.createElement("div");
    node.id = "po-print-root";
    return node;
  });

  useEffect(() => {
    if (!open || !order || !portalRoot) return;

    document.body.appendChild(portalRoot);
    document.body.classList.add("po-printing");

    return () => {
      document.body.classList.remove("po-printing");
      portalRoot.remove();
    };
  }, [open, order, portalRoot]);

  async function handleDownloadPdf() {
    if (!order) return;
    setDownloadError(null);
    setDownloading(true);
    const res = await downloadPurchaseOrderPdf(order.id, `${order.po_number}.pdf`);
    setDownloading(false);
    if (!res.ok) {
      setDownloadError(res.error ?? "Failed to download the Purchase Order PDF.");
    }
  }

  return (
    <>
      <ErpModal
        open={open}
        onClose={onClose}
        onExited={() => {
          setDownloadError(null);
          onExited?.();
        }}
        panelClassName="w-full max-w-4xl"
        ariaLabel={order ? `Print Preview · ${order.po_number}` : "Print Preview Purchase Order"}
      >
        {order ? (
          <div className="max-h-[90svh] w-full overflow-y-auto rounded-2xl border border-line bg-surface p-6 shadow-xl">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-3">
              <div>
                <p className="font-mono text-[11px] font-semibold text-accent">
                  {order.po_number}
                </p>
                <h2 className="font-display text-base font-semibold text-ink">
                  Print Preview Purchase Order
                </h2>
                <p className="text-[11px] text-muted">
                  Print directly or choose Save as PDF in your browser&apos;s print dialog.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={downloading}
                  onClick={() => void handleDownloadPdf()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-line-strong px-3 py-1.5 text-xs font-medium text-ink transition hover:bg-surface-2 disabled:opacity-50"
                >
                  <Download className="size-3.5 text-muted" aria-hidden />
                  <span>{downloading ? "Downloading..." : "Download PDF"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-accent-ink transition hover:opacity-90"
                >
                  <Printer className="size-3.5" aria-hidden />
                  <span>Print / Save as PDF</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg px-2 py-1.5 text-xs text-muted hover:bg-surface-2 hover:text-ink"
                >
                  Close
                </button>
              </div>
            </div>

            <div className="mt-4 space-y-4">
              {!isPurchaseOrderApproved(order.status) ? (
                <div className="flex items-start gap-2 rounded-xl border border-warning/35 bg-tint-peach px-3.5 py-2.5 text-xs text-[var(--tint-ink-peach)]">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
                  <p>
                    This PO is still <span className="font-mono font-semibold">{order.status}</span>.
                    Printed copies and PDF exports display a watermark until approved.
                  </p>
                </div>
              ) : null}

              {downloadError ? (
                <div className="rounded-xl border border-danger-border bg-danger-soft px-3.5 py-2.5 text-xs text-danger-ink">
                  {downloadError}
                </div>
              ) : null}

              <PurchaseOrderPrintDocument order={order} tenantName={tenantName} />
            </div>
          </div>
        ) : null}
      </ErpModal>

      {open && order && portalRoot
        ? createPortal(<PurchaseOrderPrintDocument order={order} tenantName={tenantName} />, portalRoot)
        : null}
    </>
  );
}
