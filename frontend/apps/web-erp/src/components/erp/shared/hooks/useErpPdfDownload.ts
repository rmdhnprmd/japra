"use client";

import { useCallback, useState } from "react";

export interface UseErpFileDownloadOptions<T> {
  downloader: (doc: T, filename: string) => Promise<{ ok: boolean; error?: string }>;
  getFilename: (doc: T) => string;
  onError: (message: string) => void;
  fallbackError: string;
  onBeforeDownload?: (doc: T) => void;
}

/**
 * Shared async file download busy-state and error-handling hook for ERP list and detail views.
 */
export function useErpFileDownload<T>({
  downloader,
  getFilename,
  onError,
  fallbackError,
  onBeforeDownload,
}: UseErpFileDownloadOptions<T>) {
  const [downloading, setDownloading] = useState(false);

  const handleDownload = useCallback(
    async (doc: T) => {
      onBeforeDownload?.(doc);
      setDownloading(true);
      try {
        const res = await downloader(doc, getFilename(doc));
        if (!res.ok) {
          onError(res.error ?? fallbackError);
        }
      } finally {
        setDownloading(false);
      }
    },
    [downloader, getFilename, onError, fallbackError, onBeforeDownload],
  );

  return { downloading, handleDownload };
}

/**
 * Shared PDF download busy-state and error-handling hook for ERP list and detail views.
 */
export function useErpPdfDownload<T>(options: UseErpFileDownloadOptions<T>) {
  const { downloading, handleDownload } = useErpFileDownload(options);
  return {
    downloadingPdf: downloading,
    handleDownloadPdf: handleDownload,
  };
}
