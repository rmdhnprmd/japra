"use client";

import { useCallback, useState } from "react";

interface UsePurchasingPdfDownloadOptions<T> {
  downloader: (doc: T, filename: string) => Promise<{ ok: boolean; error?: string }>;
  getFilename: (doc: T) => string;
  onError: (message: string) => void;
  fallbackError: string;
}

/**
 * Shared PDF download busy-state and error-handling hook for Purchasing list and detail views.
 */
export function usePurchasingPdfDownload<T>({
  downloader,
  getFilename,
  onError,
  fallbackError,
}: UsePurchasingPdfDownloadOptions<T>) {
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const handleDownloadPdf = useCallback(
    async (doc: T) => {
      setDownloadingPdf(true);
      try {
        const res = await downloader(doc, getFilename(doc));
        if (!res.ok) {
          onError(res.error ?? fallbackError);
        }
      } finally {
        setDownloadingPdf(false);
      }
    },
    [downloader, getFilename, onError, fallbackError],
  );

  return { downloadingPdf, handleDownloadPdf };
}

