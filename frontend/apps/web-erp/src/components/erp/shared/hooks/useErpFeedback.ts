"use client";

import type { StructuredBlockPayload } from "@japra/api-contract";
import { notify } from "@japra/ui/toast";
import { useCallback, useState, type SetStateAction } from "react";
import { formatEnumLabel } from "@/lib/workspace/formatters";
import {
  extractApiErrorMessage,
  isStructuredBlockPayload,
} from "@/lib/workspace/workspaceClient";

interface UseErpFeedbackOptions {
  /** Automatically emit react-hot-toast notifications alongside inline state. Defaults to true. */
  emitToast?: boolean;
}

function notifyStructuredBlock(payload: StructuredBlockPayload) {
  const options = {
    id: `erp-block:${payload.rule_code}`,
    description: `${formatEnumLabel(payload.rule_code)} · ${formatEnumLabel(payload.response_category)}`,
  };

  if (payload.response_category === "BLOCK") {
    notify.error(payload.user_message, options);
  } else {
    notify.warning(payload.user_message, options);
  }
}

export function useErpFeedback(options: UseErpFeedbackOptions = {}) {
  const { emitToast = true } = options;

  const [notice, setNoticeState] = useState<string | null>(null);
  const [errorMessage, setErrorMessageState] = useState<string | null>(null);
  const [blockPayload, setBlockPayload] = useState<StructuredBlockPayload | null>(null);

  const setNotice = useCallback(
    (next: SetStateAction<string | null>) => {
      setNoticeState(next);
      if (emitToast && typeof next === "string" && next.trim().length > 0) {
        notify.success(next);
      }
    },
    [emitToast],
  );

  const setErrorMessage = useCallback(
    (next: SetStateAction<string | null>) => {
      setErrorMessageState(next);
      if (emitToast && typeof next === "string" && next.trim().length > 0) {
        notify.error(next);
      }
    },
    [emitToast],
  );

  const clearFeedback = useCallback(() => {
    setNoticeState(null);
    setErrorMessageState(null);
    setBlockPayload(null);
  }, []);

  const handleApiError = useCallback(
    (data: unknown, fallbackMessage: string) => {
      if (isStructuredBlockPayload(data)) {
        setBlockPayload(data);
        if (emitToast) {
          notifyStructuredBlock(data);
        }
        return;
      }

      const resolvedMessage = extractApiErrorMessage(data, fallbackMessage);
      setErrorMessageState(resolvedMessage);
      if (emitToast) {
        notify.error(resolvedMessage);
      }
    },
    [emitToast],
  );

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
