"use client";

import type {
  DashboardColSpan,
  DashboardPreferenceDto,
  DashboardQuickAccessPreferenceDto,
  DashboardRowSpan,
  DashboardViewMode,
  DashboardWidgetLayoutItemDto,
} from "@japra/api-contract";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  fetchDashboardPreferences,
  resetDashboardPreferences,
  updateDashboardPreferences,
} from "@/lib/workspace/workspaceClient";

export type DashboardSaveStatus = "idle" | "saving" | "saved" | "error";

interface UseDashboardPreferencesParams {
  tenantId: string | null | undefined;
  userId: string | null | undefined;
  viewMode: DashboardViewMode | null | undefined;
  defaultLayout: DashboardWidgetLayoutItemDto[];
  onError?: (message: string) => void;
}

function buildCacheKey(tenantId: string, userId: string, viewMode: DashboardViewMode): string {
  return `japra:dashboard-prefs:${tenantId}:${userId}:${viewMode}`;
}

function readCachedPreference(key: string): DashboardPreferenceDto | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as DashboardPreferenceDto;
  } catch {
    return null;
  }
}

function writeCachedPreference(key: string, pref: DashboardPreferenceDto): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(pref));
  } catch {
    // Ignore storage quota errors
  }
}

export function useDashboardPreferences({
  tenantId,
  userId,
  viewMode,
  defaultLayout,
  onError,
}: UseDashboardPreferencesParams) {
  const [preference, setPreference] = useState<DashboardPreferenceDto | null>(null);
  const [saveStatus, setSaveStatus] = useState<DashboardSaveStatus>("idle");
  const [isResetting, setIsResetting] = useState(false);

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const savedBadgeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestPayloadRef = useRef<{
    widgets_layout: DashboardWidgetLayoutItemDto[];
    quick_access: DashboardQuickAccessPreferenceDto;
  } | null>(null);

  const cacheKey = tenantId && userId && viewMode ? buildCacheKey(tenantId, userId, viewMode) : null;

  const cachedPreference = useMemo(() => {
    if (!cacheKey || !viewMode) return null;
    const cached = readCachedPreference(cacheKey);
    return cached && cached.view_mode === viewMode ? cached : null;
  }, [cacheKey, viewMode]);

  const effectivePreference =
    preference && preference.view_mode === viewMode ? preference : cachedPreference;

  // Reconcile with server primary read whenever tenant/user/viewMode changes
  useEffect(() => {
    if (!tenantId || !userId || !viewMode || !cacheKey) return;

    let active = true;
    void fetchDashboardPreferences().then((res) => {
      if (!active) return;
      if (res.ok) {
        setPreference(res.data);
        writeCachedPreference(cacheKey, res.data);
      }
    });

    return () => {
      active = false;
    };
  }, [tenantId, userId, viewMode, cacheKey]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      if (savedBadgeTimerRef.current) clearTimeout(savedBadgeTimerRef.current);
    };
  }, []);

  const scheduleSave = useCallback(
    (
      nextWidgets: DashboardWidgetLayoutItemDto[],
      nextQuickAccess: DashboardQuickAccessPreferenceDto,
    ) => {
      latestPayloadRef.current = {
        widgets_layout: nextWidgets,
        quick_access: nextQuickAccess,
      };
      setSaveStatus("saving");

      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      if (savedBadgeTimerRef.current) clearTimeout(savedBadgeTimerRef.current);

      saveTimerRef.current = setTimeout(() => {
        const payload = latestPayloadRef.current;
        if (!payload) return;

        void updateDashboardPreferences(payload).then((res) => {
          if (res.ok) {
            setPreference(res.data);
            if (cacheKey) writeCachedPreference(cacheKey, res.data);
            setSaveStatus("saved");
            savedBadgeTimerRef.current = setTimeout(() => {
              setSaveStatus("idle");
            }, 2200);
          } else {
            setSaveStatus("error");
            onError?.("Failed to save dashboard layout preferences.");
          }
        });
      }, 500);
    },
    [cacheKey, onError],
  );

  const commitUpdate = useCallback(
    (
      updater: (current: {
        widgets_layout: DashboardWidgetLayoutItemDto[];
        quick_access: DashboardQuickAccessPreferenceDto;
      }) => {
        widgets_layout: DashboardWidgetLayoutItemDto[];
        quick_access: DashboardQuickAccessPreferenceDto;
      },
    ) => {
      if (!viewMode) return;

      setPreference((prev) => {
        const currentPref = prev && prev.view_mode === viewMode ? prev : cachedPreference;
        const baseWidgets =
          currentPref && currentPref.widgets_layout.length > 0
            ? currentPref.widgets_layout
            : defaultLayout;
        const baseQuickAccess: DashboardQuickAccessPreferenceDto = currentPref?.quick_access ?? {
          enabled: true,
          items: null,
        };

        const next = updater({
          widgets_layout: baseWidgets,
          quick_access: baseQuickAccess,
        });

        const nextPref: DashboardPreferenceDto = {
          view_mode: viewMode,
          widgets_layout: next.widgets_layout,
          quick_access: next.quick_access,
          is_customized: true,
          updated_at: prev?.updated_at ?? null,
        };

        if (cacheKey) writeCachedPreference(cacheKey, nextPref);
        scheduleSave(next.widgets_layout, next.quick_access);
        return nextPref;
      });
    },
    [viewMode, cachedPreference, defaultLayout, cacheKey, scheduleSave],
  );

  const reorderWidgets = useCallback(
    (activeId: string, overId: string) => {
      if (activeId === overId) return;
      commitUpdate(({ widgets_layout, quick_access }) => {
        const list = [...widgets_layout];
        const fromIndex = list.findIndex((item) => item.id === activeId);
        const toIndex = list.findIndex((item) => item.id === overId);
        if (fromIndex === -1 || toIndex === -1) {
          return { widgets_layout, quick_access };
        }
        const [moved] = list.splice(fromIndex, 1);
        list.splice(toIndex, 0, moved);
        return { widgets_layout: list, quick_access };
      });
    },
    [commitUpdate],
  );

  const resizeWidget = useCallback(
    (
      widgetId: string,
      patch: { colSpan?: DashboardColSpan; rowSpan?: DashboardRowSpan },
    ) => {
      commitUpdate(({ widgets_layout, quick_access }) => ({
        widgets_layout: widgets_layout.map((item) =>
          item.id === widgetId
            ? {
                ...item,
                col_span: patch.colSpan ?? item.col_span,
                row_span: patch.rowSpan ?? item.row_span ?? 1,
              }
            : item,
        ),
        quick_access,
      }));
    },
    [commitUpdate],
  );

  const toggleWidgetVisibility = useCallback(
    (widgetId: string, visible: boolean) => {
      commitUpdate(({ widgets_layout, quick_access }) => ({
        widgets_layout: widgets_layout.map((item) =>
          item.id === widgetId ? { ...item, visible } : item,
        ),
        quick_access,
      }));
    },
    [commitUpdate],
  );

  const setQuickAccessEnabled = useCallback(
    (enabled: boolean) => {
      commitUpdate(({ widgets_layout, quick_access }) => ({
        widgets_layout,
        quick_access: { ...quick_access, enabled },
      }));
    },
    [commitUpdate],
  );

  const setQuickAccessItems = useCallback(
    (items: string[] | null) => {
      commitUpdate(({ widgets_layout, quick_access }) => ({
        widgets_layout,
        quick_access: { ...quick_access, items },
      }));
    },
    [commitUpdate],
  );

  const resetToDefault = useCallback(async () => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    setIsResetting(true);
    setSaveStatus("saving");
    const res = await resetDashboardPreferences();
    setIsResetting(false);
    if (res.ok) {
      setPreference(res.data);
      if (cacheKey) writeCachedPreference(cacheKey, res.data);
      setSaveStatus("saved");
      savedBadgeTimerRef.current = setTimeout(() => {
        setSaveStatus("idle");
      }, 2200);
    } else {
      setSaveStatus("error");
      onError?.("Failed to reset dashboard preferences.");
    }
  }, [cacheKey, onError]);

  return {
    preference: effectivePreference,
    saveStatus,
    isResetting,
    reorderWidgets,
    resizeWidget,
    toggleWidgetVisibility,
    setQuickAccessEnabled,
    setQuickAccessItems,
    resetToDefault,
  };
}
