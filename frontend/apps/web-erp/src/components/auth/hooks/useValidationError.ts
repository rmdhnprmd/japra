"use client";

import { useCallback, useState } from "react";

export function useValidationError() {
  const [validationError, setValidationError] = useState<string | null>(null);

  const clearValidationError = useCallback(() => {
    setValidationError((prev) => (prev ? null : prev));
  }, []);

  const bindClearError = useCallback(
    <T,>(setter: (value: T) => void) =>
      (next: T) => {
        setter(next);
        setValidationError((prev) => (prev ? null : prev));
      },
    [],
  );

  return {
    validationError,
    setValidationError,
    clearValidationError,
    bindClearError,
  };
}
