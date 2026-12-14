"use client";

import { useCallback, useState } from "react";

interface UseErpCsvExportOptions {
  exporter: () => Promise<{ ok: boolean; error?: string }>;
  onError: (message: string) => void;
  fallbackError?: string;
}

/**
 * Shared CSV export state and error handling helper for ERP list workspaces.
 */
export function useErpCsvExport({
  exporter,
  onError,
  fallbackError = "Failed to export CSV.",
}: UseErpCsvExportOptions) {
  const [exportingCsv, setExportingCsv] = useState(false);

  const handleExportCsv = useCallback(async () => {
    setExportingCsv(true);
    try {
      const res = await exporter();
      if (!res.ok) {
        onError(res.error ?? fallbackError);
      }
    } finally {
      setExportingCsv(false);
    }
  }, [exporter, onError, fallbackError]);

  return { exportingCsv, handleExportCsv };
}
