"use client";

import { createContext, useCallback, useContext, useEffect, useMemo } from "react";
import { useStoredPreference } from "./useStoredPreference";

export type PosTheme = "dark" | "light";

export const POS_THEME_STORAGE_KEY = "japra:pos:theme";

interface PosThemeContextValue {
  theme: PosTheme;
  setTheme: (theme: PosTheme) => void;
  toggleTheme: () => void;
}

const PosThemeContext = createContext<PosThemeContextValue | null>(null);

function applyDocumentTheme(theme: PosTheme) {
  if (typeof document === "undefined") return;
  const el = document.documentElement;
  el.classList.remove("light", "dark");
  el.classList.add(theme);
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute("content", theme === "light" ? "#fdf5f2" : "#141211");
  }
}

function parseTheme(raw: string | null): PosTheme {
  if (raw === "light" || raw === "dark") return raw;
  return "light";
}

export function PosThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setStoredTheme] = useStoredPreference<PosTheme>(
    POS_THEME_STORAGE_KEY,
    "light",
    parseTheme,
  );

  useEffect(() => {
    applyDocumentTheme(theme);
  }, [theme]);

  const setTheme = useCallback(
    (next: PosTheme) => {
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

  return <PosThemeContext.Provider value={value}>{children}</PosThemeContext.Provider>;
}

export function usePosTheme(): PosThemeContextValue {
  const ctx = useContext(PosThemeContext);
  if (!ctx) {
    throw new Error("usePosTheme must be used inside PosThemeProvider");
  }
  return ctx;
}
