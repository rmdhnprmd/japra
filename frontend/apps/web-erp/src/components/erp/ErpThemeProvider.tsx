"use client";

import { createContext, useCallback, useContext, useEffect, useMemo } from "react";
import { useStoredPreference } from "./shared/hooks/useStoredPreference";

export type ErpTheme = "dark" | "light";

export const ERP_THEME_STORAGE_KEY = "japra:erp:theme";

interface ErpThemeContextValue {
  theme: ErpTheme;
  setTheme: (theme: ErpTheme) => void;
  toggleTheme: () => void;
}

const ErpThemeContext = createContext<ErpThemeContextValue | null>(null);

function applyDocumentTheme(theme: ErpTheme) {
  if (typeof document === "undefined") return;
  const el = document.documentElement;
  el.classList.remove("light", "dark");
  el.classList.add(theme);
}

function parseTheme(raw: string | null): ErpTheme {
  return raw === "light" ? "light" : "dark";
}

/**
 * Manages Light/Dark theme inside the authenticated ERP shell while restoring
 * the Obsidian dark theme on unmount for public landing and auth routes.
 */
export function ErpThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setStoredTheme] = useStoredPreference<ErpTheme>(
    ERP_THEME_STORAGE_KEY,
    "dark",
    parseTheme,
  );

  useEffect(() => {
    applyDocumentTheme(theme);
    return () => {
      applyDocumentTheme("dark");
    };
  }, [theme]);

  const setTheme = useCallback(
    (next: ErpTheme) => {
      applyDocumentTheme(next);
      setStoredTheme(next);
    },
    [setStoredTheme],
  );

  const toggleTheme = useCallback(() => {
    setTheme(theme === "dark" ? "light" : "dark");
  }, [theme, setTheme]);

  const value = useMemo(
    () => ({
      theme,
      setTheme,
      toggleTheme,
    }),
    [theme, setTheme, toggleTheme],
  );

  return <ErpThemeContext.Provider value={value}>{children}</ErpThemeContext.Provider>;
}

export function useErpTheme(): ErpThemeContextValue {
  const ctx = useContext(ErpThemeContext);
  if (!ctx) {
    throw new Error("useErpTheme must be used inside ErpThemeProvider");
  }
  return ctx;
}
