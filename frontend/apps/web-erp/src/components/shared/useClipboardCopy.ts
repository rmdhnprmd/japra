"use client";

import { useCallback, useEffect, useRef, useState } from "react";

interface UseClipboardCopyOptions {
  resetDelayMs?: number;
  failureMessage?: string;
}

/**
 * Copies text to the clipboard with transient target feedback and automatic timer cleanup.
 */
export function useClipboardCopy<TTarget extends string = string>({
  resetDelayMs = 2000,
  failureMessage = "Automatic copy failed. Copy the text manually.",
}: UseClipboardCopyOptions = {}) {
  const [copiedTarget, setCopiedTarget] = useState<TTarget | null>(null);
  const [copyError, setCopyError] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const copyText = useCallback(
    async (text: string, target: TTarget): Promise<boolean> => {
      setCopyError(null);
      try {
        await navigator.clipboard.writeText(text);
        setCopiedTarget(target);
        if (timerRef.current !== null) {
          window.clearTimeout(timerRef.current);
        }
        timerRef.current = window.setTimeout(() => {
          setCopiedTarget((prev) => (prev === target ? null : prev));
        }, resetDelayMs);
        return true;
      } catch {
        setCopyError(failureMessage);
        return false;
      }
    },
    [failureMessage, resetDelayMs],
  );

  return { copiedTarget, copyError, setCopyError, copyText };
}
