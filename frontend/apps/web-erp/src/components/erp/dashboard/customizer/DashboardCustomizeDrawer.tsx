"use client";

import type {
  DashboardColSpan,
  DashboardQuickAccessPreferenceDto,
  DashboardRowSpan,
  DashboardWidgetLayoutItemDto,
} from "@japra/api-contract";
import { useMemo, useState } from "react";
import { ErpDrawerFrame } from "@/components/erp/shared/overlays/ErpDrawerFrame";
import { ErpDrawer } from "@/components/erp/shared/overlays/ErpOverlay";
import { cn } from "@/lib/utils";
import { CustomizeDrawerFooter } from "./CustomizeDrawerFooter";
import {
  getDefaultQuickAccessHrefs,
  type QuickAccessCatalogItem,
  type QuickAccessCategory,
} from "./quickAccessCatalog";
import { QuickAccessCustomizeTab } from "./QuickAccessCustomizeTab";
import {
  type DashboardWidgetCategory,
  type DashboardWidgetDefinition,
  resolveOrderedWidgets,
} from "./types";
import type { DashboardSaveStatus } from "./useDashboardPreferences";
import { WidgetCustomizeTab } from "./WidgetCustomizeTab";

interface DashboardCustomizeDrawerProps {
  open: boolean;
  onClose: () => void;
  definitions: DashboardWidgetDefinition[];
  savedLayout: DashboardWidgetLayoutItemDto[] | null;
  quickAccessCatalog: QuickAccessCatalogItem[];
  quickAccessPref: DashboardQuickAccessPreferenceDto;
  saveStatus: DashboardSaveStatus;
  isResetting: boolean;
  onToggleWidget: (widgetId: string, visible: boolean) => void;
  onResizeWidget: (
    widgetId: string,
    patch: { colSpan?: DashboardColSpan; rowSpan?: DashboardRowSpan },
  ) => void;
  onSetQuickAccessEnabled: (enabled: boolean) => void;
  onSetQuickAccessItems: (items: string[] | null) => void;
  onResetToDefault: () => void;
}

const WIDGET_CATEGORY_ORDER: DashboardWidgetCategory[] = [
  "KPI & Sales",
  "Operations",
  "Finance",
  "Inventory & Purchasing",
  "People & Controls",
];

const QUICK_ACCESS_CATEGORY_ORDER: QuickAccessCategory[] = [
  "Operations",
  "Workspace",
  "Account",
];

/**
 * Slide-over preference drawer for choosing visible dashboard widgets, bento spans, and Quick Access shortcuts.
 */
export function DashboardCustomizeDrawer({
  open,
  onClose,
  definitions,
  savedLayout,
  quickAccessCatalog,
  quickAccessPref,
  saveStatus,
  isResetting,
  onToggleWidget,
  onResizeWidget,
  onSetQuickAccessEnabled,
  onSetQuickAccessItems,
  onResetToDefault,
}: DashboardCustomizeDrawerProps) {
  const [activeTab, setActiveTab] = useState<"widgets" | "quick_access">("widgets");
  const [searchQuery, setSearchQuery] = useState("");

  const availableEntries = useMemo(() => {
    return resolveOrderedWidgets(definitions, savedLayout).filter(
      (entry) => entry.definition.available,
    );
  }, [definitions, savedLayout]);

  const visibleCount = useMemo(
    () => availableEntries.filter((entry) => entry.layout.visible).length,
    [availableEntries],
  );

  const groupedWidgets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = q
      ? availableEntries.filter(
          ({ definition }) =>
            definition.title.toLowerCase().includes(q) ||
            (definition.description?.toLowerCase().includes(q) ?? false) ||
            definition.category.toLowerCase().includes(q),
        )
      : availableEntries;

    const groups = new Map<DashboardWidgetCategory, typeof availableEntries>();
    for (const cat of WIDGET_CATEGORY_ORDER) {
      groups.set(cat, []);
    }
    for (const entry of filtered) {
      groups.get(entry.definition.category)?.push(entry);
    }
    return WIDGET_CATEGORY_ORDER.map((category) => ({
      category,
      items: groups.get(category) ?? [],
    })).filter((g) => g.items.length > 0);
  }, [availableEntries, searchQuery]);

  const activeQuickAccessSet = useMemo(() => {
    if (quickAccessPref.items === null) {
      return new Set(getDefaultQuickAccessHrefs(quickAccessCatalog));
    }
    return new Set(quickAccessPref.items);
  }, [quickAccessPref.items, quickAccessCatalog]);

  const groupedQuickAccess = useMemo(() => {
    const groups = new Map<QuickAccessCategory, QuickAccessCatalogItem[]>();
    for (const cat of QUICK_ACCESS_CATEGORY_ORDER) {
      groups.set(cat, []);
    }
    for (const item of quickAccessCatalog) {
      groups.get(item.category)?.push(item);
    }
    return QUICK_ACCESS_CATEGORY_ORDER.map((category) => ({
      category,
      items: groups.get(category) ?? [],
    })).filter((g) => g.items.length > 0);
  }, [quickAccessCatalog]);

  function handleToggleQuickAccessItem(href: string) {
    const nextSet = new Set(activeQuickAccessSet);
    if (nextSet.has(href)) {
      nextSet.delete(href);
    } else {
      nextSet.add(href);
    }
    const ordered = quickAccessCatalog
      .filter((item) => nextSet.has(item.href))
      .map((item) => item.href);
    onSetQuickAccessItems(ordered);
  }

  const modeTabs = [
    {
      key: "widgets" as const,
      label: "Widgets",
      count: `${visibleCount}/${availableEntries.length}`,
    },
    {
      key: "quick_access" as const,
      label: "Quick Access",
      count: quickAccessPref.enabled ? String(activeQuickAccessSet.size) : "Off",
    },
  ];

  return (
    <ErpDrawer
      open={open}
      onClose={onClose}
      side="right"
      ariaLabel="Customize Dashboard"
      panelClassName="w-full max-w-[460px]"
    >
      <ErpDrawerFrame
        title="Customize Dashboard"
        titleClassName="text-[17px] tracking-[-0.02em]"
        subtitle="Manage visible widgets, layout size, and shortcuts."
        onClose={onClose}
        headerClassName="border-b-0 pb-3 pt-5"
        bodyClassName="flex min-h-0 flex-col overflow-hidden p-0"
        footer={
          <CustomizeDrawerFooter
            saveStatus={saveStatus}
            isResetting={isResetting}
            onResetToDefault={onResetToDefault}
            onClose={onClose}
          />
        }
      >
        <div className="shrink-0 border-b border-line/80 bg-surface px-6 pb-3.5">
          <div
            className="grid grid-cols-2 gap-1 rounded-xl bg-surface-2/75 p-1 ring-1 ring-line/60"
            role="tablist"
            aria-label="Dashboard customization sections"
          >
            {modeTabs.map(({ key, label, count }) => {
              const active = activeTab === key;
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(key)}
                  className={cn(
                    "inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg px-3 py-1.5 text-xs transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                    active
                      ? "bg-surface font-semibold text-ink shadow-2xs ring-1 ring-line/70"
                      : "font-medium text-muted hover:text-ink",
                  )}
                >
                  <span>{label}</span>
                  <span
                    className={cn(
                      "text-[11px] tabular-nums",
                      active ? "text-muted" : "text-muted/80",
                    )}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
          {activeTab === "widgets" ? (
            <WidgetCustomizeTab
              searchQuery={searchQuery}
              groupedWidgets={groupedWidgets}
              onSearchChange={setSearchQuery}
              onToggleWidget={onToggleWidget}
              onResizeWidget={onResizeWidget}
            />
          ) : (
            <QuickAccessCustomizeTab
              quickAccessPref={quickAccessPref}
              catalogCount={quickAccessCatalog.length}
              activeQuickAccessSet={activeQuickAccessSet}
              groupedQuickAccess={groupedQuickAccess}
              onSetQuickAccessEnabled={onSetQuickAccessEnabled}
              onSetQuickAccessItems={onSetQuickAccessItems}
              onToggleItem={handleToggleQuickAccessItem}
            />
          )}
        </div>
      </ErpDrawerFrame>
    </ErpDrawer>
  );
}
