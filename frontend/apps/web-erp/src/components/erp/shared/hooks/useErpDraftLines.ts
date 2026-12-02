"use client";

import { useCallback, useRef, useState } from "react";

export interface UseErpDraftLinesOptions<TLine extends { key: string }> {
  createInitialLines?: () => TLine[];
  createLine: (key: string) => TLine;
  minLines?: number;
  keyPrefix?: string;
  initialKeyCounter?: number;
}

/**
 * Shared state helper for keyed draft line items (Sales, Purchasing, Product UoMs).
 */
export function useErpDraftLines<TLine extends { key: string }>({
  createInitialLines,
  createLine,
  minLines = 1,
  keyPrefix = "line",
  initialKeyCounter = 2,
}: UseErpDraftLinesOptions<TLine>) {
  const nextKeyRef = useRef(initialKeyCounter);
  const [lines, setLines] = useState<TLine[]>(() =>
    createInitialLines ? createInitialLines() : [createLine(`${keyPrefix}-1`)],
  );

  const allocateKey = useCallback(() => {
    const key = `${keyPrefix}-${nextKeyRef.current}`;
    nextKeyRef.current += 1;
    return key;
  }, [keyPrefix]);

  const addLine = useCallback(() => {
    const key = allocateKey();
    setLines((prev) => [...prev, createLine(key)]);
  }, [allocateKey, createLine]);

  const updateLine = useCallback((key: string, patch: Partial<TLine>) => {
    setLines((prev) => prev.map((line) => (line.key === key ? { ...line, ...patch } : line)));
  }, []);

  const removeLine = useCallback(
    (key: string) => {
      setLines((prev) =>
        prev.length <= minLines ? prev : prev.filter((line) => line.key !== key),
      );
    },
    [minLines],
  );

  const replaceLines = useCallback((nextLines: TLine[]) => {
    setLines(nextLines);
  }, []);

  return {
    lines,
    setLines,
    allocateKey,
    addLine,
    updateLine,
    removeLine,
    replaceLines,
  };
}
