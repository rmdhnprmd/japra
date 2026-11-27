"use client";

import { notify } from "@japra/ui/toast";
import { useCallback, useState, type SetStateAction } from "react";

interface UsePosFeedbackOptions {
  /** Automatically emit react-hot-toast notifications alongside inline state. Defaults to true. */
  emitToast?: boolean;
}

export function usePosFeedback(options: UsePosFeedbackOptions = {}) {
  const { emitToast = true } = options;

  const [error, setErrorState] = useState<string | null>(null);
  const [notice, setNoticeState] = useState<string | null>(null);

  const setError = useCallback(
    (next: SetStateAction<string | null>) => {
      setErrorState(next);
      if (emitToast && typeof next === "string" && next.trim().length > 0) {
        notify.error(next);
      }
    },
    [emitToast],
  );

  const setNotice = useCallback(
    (next: SetStateAction<string | null>) => {
      setNoticeState(next);
      if (emitToast && typeof next === "string" && next.trim().length > 0) {
        notify.success(next);
      }
    },
    [emitToast],
  );

  const clearFeedback = useCallback(() => {
    setErrorState(null);
    setNoticeState(null);
  }, []);

  return {
    error,
    setError,
    notice,
    setNotice,
    clearFeedback,
  };
}
