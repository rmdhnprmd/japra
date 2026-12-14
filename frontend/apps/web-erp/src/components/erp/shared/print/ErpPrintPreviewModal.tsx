"use client";

import { AlertTriangle, Download, Printer, RefreshCw } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { ErpModalError, ErpModalFrame } from "@/components/erp/shared/overlays/ErpModalFrame";
import { ErpModal } from "@/components/erp/shared/overlays/ErpOverlay";
import { Spinner } from "@/components/shared/Spinner";
import { triggerBlobDownload, type PdfBlobResult } from "@/lib/workspace/workspaceClient";

interface ErpPrintPreviewModalProps {
  open: boolean;
  hasDocument: boolean;
  documentKey: string;
  filename: string;
  ariaLabel: string;
  documentNumber: string;
  title: string;
  subtitle: string;
  printButtonLabel?: string;
  loadingLabel?: string;
  toolbar?: ReactNode;
  warningBanner?: ReactNode;
  fetchPdfBlob: (signal?: AbortSignal) => Promise<PdfBlobResult>;
  onDownloadPdf?: () => Promise<{ ok: boolean; error?: string | null }>;
  downloadFallbackError: string;
  onClose: () => void;
  onExited?: () => void;
  returnFocusRef?: RefObject<HTMLElement | null>;
}

interface PdfPreviewState {
  key: string | null;
  blob: Blob | null;
  blobUrl: string | null;
  error: string | null;
}

const EMPTY_PREVIEW: PdfPreviewState = {
  key: null,
  blob: null,
  blobUrl: null,
  error: null,
};

export function ErpPrintPreviewModal({
  open,
  hasDocument,
  documentKey,
  filename,
  ariaLabel,
  documentNumber,
  title,
  subtitle,
  printButtonLabel = "Print / Save as PDF",
  loadingLabel = "Rendering exact A4 PDF preview...",
  toolbar,
  warningBanner,
  fetchPdfBlob,
  onDownloadPdf,
  downloadFallbackError,
  onClose,
  onExited,
  returnFocusRef,
}: ErpPrintPreviewModalProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const fetchRef = useRef(fetchPdfBlob);
  useEffect(() => {
    fetchRef.current = fetchPdfBlob;
  }, [fetchPdfBlob]);

  const [reloadToken, setReloadToken] = useState(0);
  const [preview, setPreview] = useState<PdfPreviewState>(EMPTY_PREVIEW);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const activeKey = open && hasDocument && documentKey ? `${documentKey}::${reloadToken}` : null;

  useEffect(() => {
    if (!activeKey) {
      return;
    }

    const controller = new AbortController();
    let createdUrl: string | null = null;
    let active = true;

    void fetchRef.current(controller.signal).then((res) => {
      if (!active || controller.signal.aborted) {
        return;
      }
      if (!res.ok) {
        setPreview({
          key: activeKey,
          blob: null,
          blobUrl: null,
          error: res.error || downloadFallbackError,
        });
        return;
      }
      createdUrl = URL.createObjectURL(res.blob);
      setPreview({
        key: activeKey,
        blob: res.blob,
        blobUrl: createdUrl,
        error: null,
      });
    });

    return () => {
      active = false;
      controller.abort();
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [activeKey, downloadFallbackError]);

  const isPreviewReady = activeKey !== null && preview.key === activeKey;
  const loadingPreview = activeKey !== null && !isPreviewReady;
  const previewUrl = isPreviewReady ? preview.blobUrl : null;
  const previewBlob = isPreviewReady ? preview.blob : null;
  const previewError = isPreviewReady ? preview.error : null;

  async function handleDownloadPdf() {
    if (!hasDocument) return;
    setDownloadError(null);

    if (previewBlob) {
      triggerBlobDownload(previewBlob, filename);
      return;
    }

    setDownloading(true);
    const res = onDownloadPdf ? await onDownloadPdf() : await fetchRef.current();
    setDownloading(false);

    if (!res.ok) {
      setDownloadError(res.error ?? downloadFallbackError);
      return;
    }

    if ("blob" in res && res.blob) {
      triggerBlobDownload(res.blob, filename);
    }
  }

  function handlePrintPdf() {
    if (!previewUrl) return;
    const win = iframeRef.current?.contentWindow;
    if (win) {
      try {
        win.focus();
        win.print();
        return;
      } catch {
        // Fallback to opening the PDF blob in a new tab if direct iframe print is blocked.
      }
    }
    window.open(previewUrl, "_blank", "noopener,noreferrer");
  }

  return (
    <ErpModal
      open={open}
      onClose={onClose}
      returnFocusRef={returnFocusRef}
      onExited={() => {
        setDownloadError(null);
        setPreview(EMPTY_PREVIEW);
        onExited?.();
      }}
      panelClassName="w-full max-w-4xl"
      ariaLabel={ariaLabel}
    >
      {hasDocument ? (
        <ErpModalFrame
          eyebrow={documentNumber}
          title={title}
          subtitle={subtitle}
          onClose={onClose}
          className="max-h-[92svh]"
          actions={
            <>
              <ErpButton
                variant="secondary"
                size="sm"
                disabled={downloading || loadingPreview}
                onClick={() => void handleDownloadPdf()}
                className="inline-flex items-center gap-1.5 rounded-lg"
              >
                <Download className="size-3.5 text-muted" aria-hidden />
                <span>{downloading ? "Downloading..." : "Download PDF"}</span>
              </ErpButton>
              <ErpButton
                variant="primary"
                size="sm"
                disabled={!previewUrl}
                onClick={handlePrintPdf}
                className="inline-flex items-center gap-1.5 rounded-lg"
              >
                <Printer className="size-3.5" aria-hidden />
                <span>{printButtonLabel}</span>
              </ErpButton>
            </>
          }
        >
          <div className="mt-4 space-y-4">
            {toolbar}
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

            <div className="overflow-hidden rounded-xl border border-zinc-300 bg-white shadow-sm">
              {loadingPreview ? (
                <div className="flex h-[70vh] min-h-[520px] flex-col items-center justify-center gap-3 bg-zinc-50 text-zinc-600">
                  <Spinner className="size-6 text-[#6354c7]" />
                  <p className="text-xs font-medium">{loadingLabel}</p>
                </div>
              ) : previewError ? (
                <div className="flex h-[50vh] min-h-[360px] flex-col items-center justify-center gap-3 bg-zinc-50 px-6 text-center">
                  <p className="text-sm font-semibold text-zinc-800">{previewError}</p>
                  <ErpButton
                    variant="secondary"
                    size="sm"
                    onClick={() => setReloadToken((token) => token + 1)}
                    className="inline-flex items-center gap-1.5 rounded-lg"
                  >
                    <RefreshCw className="size-3.5" aria-hidden />
                    <span>Retry Preview</span>
                  </ErpButton>
                </div>
              ) : previewUrl ? (
                <iframe
                  ref={iframeRef}
                  src={`${previewUrl}#toolbar=0&navpanes=0&view=FitH`}
                  title={ariaLabel}
                  className="block h-[72vh] min-h-[540px] w-full bg-white"
                />
              ) : null}
            </div>
          </div>
        </ErpModalFrame>
      ) : null}
    </ErpModal>
  );
}
