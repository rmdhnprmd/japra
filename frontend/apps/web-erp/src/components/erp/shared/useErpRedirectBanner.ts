"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

export interface ErpRedirectBanner {
  kind: "notice" | "error";
  text: string;
}

/**
 * Builds a single-parameter redirect notice banner (e.g., `?created=CODE` or `?dispatched=DO-01`).
 */
export function createCreatedRedirectBannerBuilder(
  formatNotice: (createdValue: string) => string,
  paramKey = "created",
): (searchParams: URLSearchParams) => ErpRedirectBanner | null {
  return (searchParams) => {
    const value = searchParams.get(paramKey);
    if (!value) return null;
    return { kind: "notice", text: formatNotice(value) };
  };
}

/**
 * Builds a mode-aware redirect banner (e.g., `?created=DOC-01&mode=submitted|submit_failed|draft`).
 */
export function createModeRedirectBannerBuilder(config: {
  paramKey?: string;
  modeKey?: string;
  modes: Record<string, (createdValue: string) => ErpRedirectBanner>;
  fallback: (createdValue: string) => ErpRedirectBanner;
}): (searchParams: URLSearchParams) => ErpRedirectBanner | null {
  const paramKey = config.paramKey ?? "created";
  const modeKey = config.modeKey ?? "mode";
  return (searchParams) => {
    const createdValue = searchParams.get(paramKey);
    if (!createdValue) return null;
    const mode = searchParams.get(modeKey);
    const formatter = mode ? config.modes[mode] : undefined;
    return formatter ? formatter(createdValue) : config.fallback(createdValue);
  };
}

/**
 * Captures one-time query-string feedback banners after create/dispatch redirects
 * and cleans up the transient search parameters from the URL.
 */
export function useErpRedirectBanner(
  buildBanner: (searchParams: URLSearchParams) => ErpRedirectBanner | null,
  keysToStrip: ReadonlyArray<string>,
  resolveCleanHref: (searchParams: URLSearchParams) => string,
) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [redirectBanner, setRedirectBanner] = useState<ErpRedirectBanner | null>(() =>
    buildBanner(searchParams),
  );

  const shouldStrip = keysToStrip.some((key) => searchParams.has(key));

  useEffect(() => {
    if (shouldStrip) {
      router.replace(resolveCleanHref(searchParams), { scroll: false });
    }
  }, [resolveCleanHref, router, searchParams, shouldStrip]);

  const clearRedirectBanner = useCallback(() => {
    setRedirectBanner(null);
  }, []);

  return { redirectBanner, clearRedirectBanner };
}
