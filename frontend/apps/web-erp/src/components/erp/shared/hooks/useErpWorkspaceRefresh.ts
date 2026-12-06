"use client";

import { useCallback } from "react";
import type { useErpFeedback } from "./useErpFeedback";

type ErpFeedbackHandle = ReturnType<typeof useErpFeedback>;

/**
 * Standardizes tab mutation refresh/error callbacks and toolbar manual refresh across ERP workspaces.
 */
export function useErpWorkspaceRefresh(
  feedback: ErpFeedbackHandle,
  reload: () => Promise<void>,
) {
  const { setNotice, setErrorMessage, clearFeedback } = feedback;

  const handleRefresh = useCallback(
    async (msg: string) => {
      setErrorMessage(null);
      setNotice(msg);
      await reload();
    },
    [reload, setErrorMessage, setNotice],
  );

  const handleError = useCallback(
    (msg: string) => {
      setNotice(null);
      setErrorMessage(msg);
    },
    [setErrorMessage, setNotice],
  );

  const handleManualRefresh = useCallback(async () => {
    clearFeedback();
    await reload();
  }, [clearFeedback, reload]);

  return { handleRefresh, handleError, handleManualRefresh };
}
