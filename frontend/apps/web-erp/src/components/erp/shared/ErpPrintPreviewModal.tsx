"use client";

import { AlertTriangle, Download, Printer } from "lucide-react";
import { useState, type ReactNode } from "react";
import { ErpCallout } from "@/components/erp/shared/ErpCallout";
import { ErpModalError } from "@/components/erp/shared/ErpModalFrame";
import { ErpModal } from "@/components/erp/shared/ErpOverlay";
import { ErpPrintPortal } from "@/components/erp/shared/ErpPrintPortal";

interface ErpPrintPreviewModalProps {
  open: boolean;
  hasDocument: boolean;
  ariaLabel: string;
  documentNumber: string;
  title: string;
  subtitle: string;
  printButtonLabel?: string;
  warningBanner?: ReactNode;
  onDownloadPdf: () => Promise<{ ok: boolean; error?: string | null }>;
  downloadFallbackError: string;
  printRootId?: string;
  printBodyClassName?: string;
  onClose: () => void;
  onExited?: () => void;
  children: ReactNode;
}

export function ErpPrintPreviewModal({
  open,
  hasDocument,
  ariaLabel,
  documentNumber,
  title,
  subtitle,
  printButtonLabel = "Print / Save as PDF",
  warningBanner,
  onDownloadPdf,
  downloadFallbackError,
  printRootId = "erp-print-root",
  printBodyClassName = "erp-printing",
  onClose,
  onExited,
  children,
}: ErpPrintPreviewModalProps) {
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  async function handleDownloadPdf() {
    if (!hasDocument) return;
    setDownloadError(null);
    setDownloading(true);
    const res = await onDownloadPdf();
    setDownloading(false);
    if (!res.ok) {
      setDownloadError(res.error ?? downloadFallbackError);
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
        ariaLabel={ariaLabel}
      >
        {hasDocument ? (
          <div className="max-h-[90svh] w-full overflow-y-auto rounded-2xl border border-line bg-surface p-6 shadow-xl">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-3">
              <div>
                <p className="font-mono text-[11px] font-semibold text-accent">
                  {documentNumber}
                </p>
                <h2 className="font-display text-base font-semibold text-ink">{title}</h2>
                <p className="text-[11px] text-muted">{subtitle}</p>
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
                  <span>{printButtonLabel}</span>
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
              {warningBanner ? (
                <ErpCallout
                  tone="warning"
                  className="px-3.5 py-2.5"
                  icon={<AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />}
                >
                  <div>{warningBanner}</div>
                </ErpCallout>
              ) : null}

              <ErpModalError message={downloadError} />

              {children}
            </div>
          </div>
        ) : null}
      </ErpModal>

      <ErpPrintPortal
        active={open && hasDocument}
        rootId={printRootId}
        bodyClassName={printBodyClassName}
      >
        {hasDocument ? children : null}
      </ErpPrintPortal>
    </>
  );
}
