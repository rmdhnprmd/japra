"use client";

import type {
  DashboardColSpan,
  DashboardQuickAccessPreferenceDto,
  DashboardRowSpan,
  DashboardWidgetLayoutItemDto,
} from "@japra/api-contract";
import { Check, LayoutGrid, RotateCcw, Sparkles } from "lucide-react";
import { useMemo, useState } from "react";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpDrawerFrame } from "@/components/erp/shared/overlays/ErpDrawerFrame";
import { ErpDrawer } from "@/components/erp/shared/overlays/ErpOverlay";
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
      Icon: LayoutGrid,
      badge: `${visibleCount}/${availableEntries.length}`,
    },
    {
      key: "quick_access" as const,
      label: "Quick Access",
      Icon: Sparkles,
      badge: quickAccessPref.enabled ? String(activeQuickAccessSet.size) : "Off",
    },
  ];

  return (
    <ErpDrawer
      open={open}
      onClose={onClose}
      side="right"
      ariaLabel="Customize Dashboard"
      panelClassName="w-full max-w-[440px]"
    >
      <ErpDrawerFrame
        eyebrow="PERSONAL WORKSPACE"
        title="Customize Dashboard"
        subtitle="Choose which widgets and Quick Access shortcuts appear on your dashboard. Hover any card on desktop to drag or resize."
        onClose={onClose}
        bodyClassName="space-y-4 p-5"
        footer={
          <div className="flex items-center justify-between gap-3 border-t border-line bg-surface px-5 py-3.5">
            <ErpButton
              type="button"
              variant="surface"
              size="sm"
              rounded="full"
              disabled={isResetting}
              onClick={onResetToDefault}
              className="gap-1.5"
            >
              <RotateCcw className="size-3.5" aria-hidden />
              <span>{isResetting ? "Resetting..." : "Reset to Default"}</span>
            </ErpButton>

            <div className="flex items-center gap-2">
              {saveStatus === "saving" ? (
                <span className="font-mono text-[11px] text-muted">Saving...</span>
              ) : saveStatus === "saved" ? (
                <span className="inline-flex items-center gap-1 font-mono text-[11px] text-success">
                  <Check className="size-3.5" aria-hidden />
                  Saved
                </span>
              ) : saveStatus === "error" ? (
                <span className="font-mono text-[11px] text-danger">Save failed</span>
              ) : null}

              <ErpButton
                type="button"
                variant="primary"
                size="sm"
                rounded="full"
                onClick={onClose}
              >
                Done
              </ErpButton>
            </div>
          </div>
        }
      >
        <div
          className="grid grid-cols-2 gap-1.5 rounded-full border border-line bg-bg p-1"
          role="tablist"
          aria-label="Dashboard customization sections"
        >
          {modeTabs.map(({ key, label, Icon, badge }) => {
            const active = activeTab === key;
            return (
              <ErpButton
                key={key}
                type="button"
                role="tab"
                aria-selected={active}
                variant="ghost"
                size="sm"
                rounded="full"
                onClick={() => setActiveTab(key)}
                className={`justify-center font-semibold ${
                  active ? "bg-surface text-ink shadow-xs hover:bg-surface" : ""
                }`}
              >
                <Icon className="size-3.5" aria-hidden />
                <span>{label}</span>
                <span className="rounded-full bg-surface-2 px-1.5 py-0.5 font-mono text-[10px] text-muted">
                  {badge}
                </span>
              </ErpButton>
            );
          })}
        </div>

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
      </ErpDrawerFrame>
    </ErpDrawer>
  );
}
