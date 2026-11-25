"use client";

import { useCallback, useState } from "react";
import type { ApiResponse } from "@/lib/apiClient";
import type { useErpFeedback } from "./useErpFeedback";

type ErpFeedbackHandle = ReturnType<typeof useErpFeedback>;

interface RunMutationOptions<TData> {
  errorFallback: string;
  onError?: (res: ApiResponse<TData>) => void;
  onSuccess: (res: ApiResponse<TData>) => Promise<void> | void;
}

/**
 * Wraps ERP mutation calls with consistent feedback clearing, submitting state,
 * structured block/error handling, and success callbacks.
 */
export function useErpMutation(feedback: ErpFeedbackHandle) {
  const [submitting, setSubmitting] = useState(false);

  const runMutation = useCallback(
    async <TData>(
      action: () => Promise<ApiResponse<TData>>,
      options: RunMutationOptions<TData>,
    ): Promise<boolean> => {
      feedback.clearFeedback();
      setSubmitting(true);
      try {
        const res = await action();
        if (!res.ok) {
          options.onError?.(res);
          feedback.handleApiError(res.data, options.errorFallback);
          return false;
        }
        await options.onSuccess(res);
        return true;
      } finally {
        setSubmitting(false);
      }
    },
    [feedback],
  );

  return { submitting, runMutation };
}
