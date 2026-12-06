"use client";

import { useCallback, useMemo, useState } from "react";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { fetchCustomerLocationNames } from "@/lib/workspace/workspaceClient";

export const DEFAULT_CUSTOMER_LOCATION_OPTIONS = [
  "Head Office",
  "Branch Office",
  "Warehouse",
] as const;

export function useCustomerLocationOptions(initialValue?: string | null) {
  const [remoteOptions, setRemoteOptions] = useState<string[]>([]);
  const [customOptions, setCustomOptions] = useState<string[]>([]);

  const loadLocations = useCallback(async (isCurrent: () => boolean) => {
    const res = await fetchCustomerLocationNames();
    if (!isCurrent()) return;
    if (res.ok && res.data?.data) {
      setRemoteOptions(res.data.data);
    }
  }, []);

  useErpAsyncLoad(loadLocations);

  const addLocationOption = useCallback((rawName: string) => {
    const normalized = rawName.trim();
    if (!normalized) return;
    setCustomOptions((prev) => {
      const exists = prev.some(
        (item) => item.toLowerCase() === normalized.toLowerCase(),
      );
      return exists ? prev : [...prev, normalized];
    });
  }, []);

  const options = useMemo(() => {
    const merged: string[] = [
      ...DEFAULT_CUSTOMER_LOCATION_OPTIONS,
      ...remoteOptions,
      ...customOptions,
    ];
    if (initialValue?.trim()) {
      merged.push(initialValue.trim());
    }

    const seen = new Set<string>();
    const deduped: string[] = [];
    for (const option of merged) {
      const trimmed = option.trim();
      if (!trimmed) continue;
      const key = trimmed.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      deduped.push(trimmed);
    }
    return deduped;
  }, [remoteOptions, customOptions, initialValue]);

  return { options, addLocationOption };
}
