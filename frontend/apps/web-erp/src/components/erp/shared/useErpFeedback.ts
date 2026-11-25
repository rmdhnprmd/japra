"use client";

import type { StructuredBlockPayload } from "@japra/api-contract";
import { useCallback, useState } from "react";
import {
  extractApiErrorMessage,
  isStructuredBlockPayload,
} from "@/lib/workspace/workspaceClient";

export function useErpFeedback() {
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [blockPayload, setBlockPayload] = useState<StructuredBlockPayload | null>(null);

  const clearFeedback = useCallback(() => {
    setNotice(null);
    setErrorMessage(null);
    setBlockPayload(null);
  }, []);

  const handleApiError = useCallback((data: unknown, fallbackMessage: string) => {
    if (isStructuredBlockPayload(data)) {
      setBlockPayload(data);
    } else {
      setErrorMessage(extractApiErrorMessage(data, fallbackMessage));
    }
  }, []);

  return {
    notice,
    setNotice,
    errorMessage,
    setErrorMessage,
    blockPayload,
    setBlockPayload,
    clearFeedback,
    handleApiError,
  };
}
