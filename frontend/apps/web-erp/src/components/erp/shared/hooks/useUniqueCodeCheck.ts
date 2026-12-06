"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type UniqueCodeStatus =
  | "idle"
  | "checking"
  | "available"
  | "taken"
  | "error";

export interface UniqueCodeCheckState {
  status: UniqueCodeStatus;
  checkedCode: string;
  isChecking: boolean;
  isTaken: boolean;
  isAvailable: boolean;
  markTaken: (code: string) => void;
}

interface UseUniqueCodeCheckOptions {
  code: string;
  checkExists: (normalizedCode: string) => Promise<boolean>;
  debounceMs?: number;
  enabled?: boolean;
}

interface ResolvedCodeResult {
  code: string;
  status: "available" | "taken" | "error";
}

/**
 * Reusable debounced uniqueness check for master-record codes (e.g., Customer Code, Supplier Code).
 * Normalizes input with trim().toUpperCase() to match backend uniqueness rules.
 */
export function useUniqueCodeCheck({
  code,
  checkExists,
  debounceMs = 350,
  enabled = true,
}: UseUniqueCodeCheckOptions): UniqueCodeCheckState {
  const normalizedCode = code.trim().toUpperCase();
  const [resolved, setResolved] = useState<ResolvedCodeResult | null>(null);
  const requestIdRef = useRef(0);

  useEffect(() => {
    const requestId = ++requestIdRef.current;
    if (!enabled || !normalizedCode) {
      return;
    }

    const timer = window.setTimeout(async () => {
      try {
        const exists = await checkExists(normalizedCode);
        if (requestIdRef.current !== requestId) return;
        setResolved({
          code: normalizedCode,
          status: exists ? "taken" : "available",
        });
      } catch {
        if (requestIdRef.current !== requestId) return;
        setResolved({ code: normalizedCode, status: "error" });
      }
    }, debounceMs);

    return () => {
      window.clearTimeout(timer);
    };
  }, [normalizedCode, checkExists, debounceMs, enabled]);

  const markTaken = useCallback((rawCode: string) => {
    const normalized = rawCode.trim().toUpperCase();
    if (!normalized) return;
    requestIdRef.current += 1;
    setResolved({ code: normalized, status: "taken" });
  }, []);

  const status: UniqueCodeStatus =
    !enabled || !normalizedCode
      ? "idle"
      : resolved?.code === normalizedCode
        ? resolved.status
        : "checking";

  return {
    status,
    checkedCode: normalizedCode,
    isChecking: status === "checking",
    isTaken: status === "taken",
    isAvailable: status === "available",
    markTaken,
  };
}
