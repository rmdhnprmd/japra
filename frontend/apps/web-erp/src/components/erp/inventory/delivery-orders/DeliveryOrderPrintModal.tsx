"use client";

import type { DeliveryOrderDto } from "@japra/api-contract";
import { FileText, Printer } from "lucide-react";
import { useState, type RefObject } from "react";
import {
  ErpDocumentPrintModal,
  ErpWatermarkPrintWarning,
} from "@/components/erp/shared/print/ErpDocumentPrintModal";
import { cn } from "@/lib/utils";
import {
  downloadDeliveryOrderPdf,
  fetchDeliveryOrderPdfBlob,
  type DeliveryOrderPdfFormat,
} from "@/lib/workspace/workspaceClient";

interface DeliveryOrderPrintModalProps {
  open: boolean;
  order: DeliveryOrderDto | null;
  onClose: () => void;
  onExited?: () => void;
  returnFocusRef?: RefObject<HTMLElement | null>;
}

const FORMAT_OPTIONS: ReadonlyArray<{
  key: DeliveryOrderPdfFormat;
  label: string;
  spec: string;
}> = [
  { key: "a4", label: "A4 Standard", spec: "210 x 297 mm" },
  { key: "dot_matrix", label: "Dot Matrix", spec: '9.5" x 5.5"' },
];

export function DeliveryOrderPrintModal({
  open,
  order,
  onClose,
  onExited,
  returnFocusRef,
}: DeliveryOrderPrintModalProps) {
  const [format, setFormat] = useState<DeliveryOrderPdfFormat>("a4");

  const showWatermarkWarning =
    format === "a4" &&
    (order?.status === "CANCELLED" || order?.status === "HOLD_OOS_CONFLICT");

  const filename = order
    ? format === "dot_matrix"
      ? `${order.do_number}-dot-matrix.pdf`
      : `${order.do_number}.pdf`
    : "delivery-order.pdf";

  const formatHelper =
    format === "dot_matrix"
      ? "Monochrome high-contrast for LX-310 / LQ-310 continuous form (3-4 ply NCR) · No pricing."
      : "Blind delivery note with 3-party handover signatures · No pricing.";

  return (
    <ErpDocumentPrintModal
      open={open}
      document={order}
      documentLabel="Delivery Order"
      defaultFilename="delivery-order.pdf"
      filename={filename}
      subtitle={
        format === "dot_matrix"
          ? 'Continuous Form 9.5" × 5.5" preview — optimized monochrome layout for Dot Matrix printers.'
          : "Exact A4 Delivery Order preview — print directly or download the identical file."
      }
      loadingLabel={
        format === "dot_matrix"
          ? 'Rendering 9.5" × 5.5" Dot Matrix preview...'
          : "Rendering A4 Delivery Order PDF preview..."
      }
      getDocumentNumber={(doc) => doc.do_number}
      getDocumentKey={(doc) =>
        `do:${doc.id}:${format}:${doc.status}:${doc.courier_name ?? ""}:${doc.tracking_number ?? ""}:${doc.notes ?? ""}`
      }
      toolbar={
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface-2/60 px-3 py-2">
          <div
            role="group"
            aria-label="Delivery order paper format"
            className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-line bg-surface p-0.5"
          >
            {FORMAT_OPTIONS.map((opt) => {
              const active = format === opt.key;
              const Icon = opt.key === "dot_matrix" ? Printer : FileText;
              return (
                <button
                  key={opt.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setFormat(opt.key)}
                  className={cn(
                    "inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors",
                    active
                      ? "bg-accent font-semibold text-accent-ink shadow-2xs"
                      : "text-muted hover:bg-surface-2 hover:text-ink",
                  )}
                >
                  <Icon className="size-3.5 shrink-0" aria-hidden />
                  <span>{opt.label}</span>
                  <span
                    className={cn(
                      "font-mono text-[10.5px]",
                      active ? "text-accent-ink/75" : "text-muted/80",
                    )}
                  >
                    {opt.spec}
                  </span>
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-muted">{formatHelper}</p>
        </div>
      }
      warningBanner={
        order && showWatermarkWarning ? (
          <ErpWatermarkPrintWarning
            documentLabel="delivery order"
            status={order.status}
            suffix="and prints with a background watermark."
          />
        ) : undefined
      }
      fetchPdfBlobById={(id, signal) => fetchDeliveryOrderPdfBlob(id, format, signal)}
      downloadPdfById={(id, name) => downloadDeliveryOrderPdf(id, name, format)}
      onClose={onClose}
      onExited={onExited}
      returnFocusRef={returnFocusRef}
    />
  );
}
