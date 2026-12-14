"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { DOCS_COPY, type DocsUiCopy } from "@/lib/docs/i18n";
import { DEFAULT_DOCS_LOCALE, type DocsLocale } from "@/lib/docs/types";

const STORAGE_KEY = "japra-docs-locale";

interface DocsLocaleContextValue {
  locale: DocsLocale;
  copy: DocsUiCopy;
  setLocale: (next: DocsLocale) => void;
}

const DocsLocaleContext = createContext<DocsLocaleContextValue | null>(null);

function parseDocsLocale(raw: string | null): DocsLocale | null {
  if (!raw) return null;
  const normalized = raw.trim().toLowerCase();
  if (normalized === "en" || normalized === "id") {
    return normalized;
  }
  return null;
}

function persistLocale(next: DocsLocale) {
  try {
    window.localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // Ignore storage failures in restricted browser contexts.
  }
}

export function DocsLocaleProvider({ children }: { children: ReactNode }) {
  // Always initialize to DEFAULT_DOCS_LOCALE ("en") so SSR and initial client hydration match.
  const [locale, setLocaleState] = useState<DocsLocale>(DEFAULT_DOCS_LOCALE);

  useEffect(() => {
    let resolved: DocsLocale | null = null;
    try {
      const urlParam = new URLSearchParams(window.location.search).get("lang");
      resolved = parseDocsLocale(urlParam);
      if (resolved) {
        persistLocale(resolved);
      } else {
        resolved = parseDocsLocale(window.localStorage.getItem(STORAGE_KEY));
      }
    } catch {
      resolved = null;
    }

    if (resolved && resolved !== DEFAULT_DOCS_LOCALE) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional post-hydration preference sync
      setLocaleState(resolved);
    }
  }, []);

  const setLocale = useCallback((next: DocsLocale) => {
    setLocaleState(next);
    persistLocale(next);
  }, []);

  const value = useMemo<DocsLocaleContextValue>(
    () => ({
      locale,
      copy: DOCS_COPY[locale],
      setLocale,
    }),
    [locale, setLocale]
  );

  return (
    <DocsLocaleContext.Provider value={value}>
      {children}
    </DocsLocaleContext.Provider>
  );
}

export function useDocsLocale(): DocsLocaleContextValue {
  const ctx = useContext(DocsLocaleContext);
  if (ctx) return ctx;

  return {
    locale: DEFAULT_DOCS_LOCALE,
    copy: DOCS_COPY[DEFAULT_DOCS_LOCALE],
    setLocale: () => {},
  };
}

export function DocsSkipLink() {
  const { copy } = useDocsLocale();
  return (
    <a
      href="#main"
      className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:rounded-full focus:bg-accent focus:px-4 focus:py-2 focus:text-accent-ink"
    >
      {copy.shell.skipToMain}
    </a>
  );
}
