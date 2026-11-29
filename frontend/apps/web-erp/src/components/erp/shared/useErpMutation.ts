"use client";

import { useCallback, useState } from "react";
import type { ApiResponse } from "@/lib/apiClient";
import { extractApiErrorMessage } from "@/lib/workspace/workspaceClient";
import type { useErpFeedback } from "./useErpFeedback";

type ErpFeedbackHandle = ReturnType<typeof useErpFeedback>;
type ErpMutationErrorTarget = "feedback" | "local";

interface UseErpMutationConfig {
  errorTarget?: ErpMutationErrorTarget;
  onBefore?: () => void;
}

interface RunMutationOptions<TData> {
  errorFallback: string;
  errorTarget?: ErpMutationErrorTarget;
  successNotice?: string;
  onBefore?: () => void;
  onError?: (res: ApiResponse<TData>) => void;
  onSuccess?: (res: ApiResponse<TData>) => Promise<void> | void;
}

/**
 * Wraps ERP mutation calls with consistent feedback clearing, submitting state,
 * structured block/local error handling, and success callbacks.
 */
export function useErpMutation(
  feedback?: ErpFeedbackHandle,
  config: UseErpMutationConfig = {},
) {
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const defaultErrorTarget = config.errorTarget ?? (feedback ? "feedback" : "local");
  const defaultOnBefore = config.onBefore;

  const clearError = useCallback(() => {
    setErrorMessage(null);
  }, []);

  const executeMutation = useCallback(
    async <TData>(
      action: () => Promise<ApiResponse<TData>>,
      options: RunMutationOptions<TData>,
    ): Promise<ApiResponse<TData> | null> => {
      feedback?.clearFeedback();
      defaultOnBefore?.();
      options.onBefore?.();
      setErrorMessage(null);
      setSubmitting(true);
      try {
        const res = await action();
        if (!res.ok) {
          options.onError?.(res);
          const target = options.errorTarget ?? defaultErrorTarget;
          if (target === "local" || !feedback) {
            setErrorMessage(extractApiErrorMessage(res.data, options.errorFallback));
          } else {
            feedback.handleApiError(res.data, options.errorFallback);
          }
          return null;
        }
        if (options.successNotice && feedback) {
          feedback.setNotice(options.successNotice);
        }
        await options.onSuccess?.(res);
        return res;
      } finally {
        setSubmitting(false);
      }
    },
    [defaultErrorTarget, defaultOnBefore, feedback],
  );

  const runMutation = useCallback(
    async <TData>(
      action: () => Promise<ApiResponse<TData>>,
      options: RunMutationOptions<TData>,
    ): Promise<boolean> => {
      const res = await executeMutation(action, options);
      return res !== null;
    },
    [executeMutation],
  );

  return {
    submitting,
    errorMessage,
    setErrorMessage,
    clearError,
    runMutation,
    executeMutation,
  };
}
