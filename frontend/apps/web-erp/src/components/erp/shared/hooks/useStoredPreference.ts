"use client";

import { useCallback, useSyncExternalStore } from "react";

const PREFERENCE_CHANGE_EVENT = "japra:erp:preference-change";

/**
 * Safely reads and parses a JSON value from localStorage on the client.
 */
export function readStoredJson<T>(storageKey: string): T | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

/**
 * Safely serializes a JSON value into localStorage and notifies same-tab listeners.
 */
export function writeStoredJson<T>(storageKey: string, value: T): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(value));
    window.dispatchEvent(new CustomEvent(PREFERENCE_CHANGE_EVENT, { detail: storageKey }));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

/**
 * Reads and persists a string preference in localStorage with SSR-safe hydration
 * and cross-tab / same-tab synchronization.
 */
export function useStoredPreference<T extends string>(
  storageKey: string,
  defaultValue: T,
  parse: (raw: string | null) => T,
): [T, (next: T) => void] {
  const subscribe = useCallback(
    (onStoreChange: () => void) => {
      if (typeof window === "undefined") return () => {};
      const handleStorage = (e: StorageEvent) => {
        if (e.key === storageKey) onStoreChange();
      };
      const handleCustom = (e: Event) => {
        if ((e as CustomEvent<string>).detail === storageKey) onStoreChange();
      };
      window.addEventListener("storage", handleStorage);
      window.addEventListener(PREFERENCE_CHANGE_EVENT, handleCustom);
      return () => {
        window.removeEventListener("storage", handleStorage);
        window.removeEventListener(PREFERENCE_CHANGE_EVENT, handleCustom);
      };
    },
    [storageKey],
  );

  const getSnapshot = useCallback((): T => {
    if (typeof window === "undefined") return defaultValue;
    try {
      return parse(window.localStorage.getItem(storageKey));
    } catch {
      return defaultValue;
    }
  }, [storageKey, defaultValue, parse]);

  const value = useSyncExternalStore<T>(subscribe, getSnapshot, () => defaultValue);

  const setValue = useCallback(
    (next: T) => {
      try {
        window.localStorage.setItem(storageKey, next);
      } catch {
        // Ignore storage quota / privacy mode errors
      }
      window.dispatchEvent(new CustomEvent(PREFERENCE_CHANGE_EVENT, { detail: storageKey }));
    },
    [storageKey],
  );

  return [value, setValue];
}
