"use client";

import type { DashboardQuickAccessPreferenceDto } from "@japra/api-contract";
import { ErpButton, ErpSwitch } from "@/components/erp/shared/forms/ErpFormPrimitives";
import type { QuickAccessCatalogItem, QuickAccessCategory } from "./quickAccessCatalog";
import { QuickAccessCustomizeRow } from "./QuickAccessCustomizeRow";

interface QuickAccessGroup {
  category: QuickAccessCategory;
  items: QuickAccessCatalogItem[];
}

interface QuickAccessCustomizeTabProps {
  quickAccessPref: DashboardQuickAccessPreferenceDto;
  catalogCount: number;
  activeQuickAccessSet: Set<string>;
  groupedQuickAccess: ReadonlyArray<QuickAccessGroup>;
  onSetQuickAccessEnabled: (enabled: boolean) => void;
  onSetQuickAccessItems: (items: string[] | null) => void;
  onToggleItem: (href: string) => void;
}

/**
 * Quick Access shortcut preferences tab inside `DashboardCustomizeDrawer`.
 */
export function QuickAccessCustomizeTab({
  quickAccessPref,
  catalogCount,
  activeQuickAccessSet,
  groupedQuickAccess,
  onSetQuickAccessEnabled,
  onSetQuickAccessItems,
  onToggleItem,
}: QuickAccessCustomizeTabProps) {
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3 rounded-xl bg-bg/75 px-4 py-3.5 ring-1 ring-line/70">
        <div className="min-w-0">
          <p className="text-[13px] font-medium text-ink">Show Quick Access</p>
          <p className="mt-0.5 text-xs text-muted">
            Display module shortcuts below your widgets.
          </p>
        </div>
        <ErpSwitch
          checked={quickAccessPref.enabled}
          onCheckedChange={onSetQuickAccessEnabled}
          ariaLabel="Show Quick Access on Dashboard"
        />
      </div>

      {quickAccessPref.enabled ? (
        <div className="space-y-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-muted tabular-nums">
              {activeQuickAccessSet.size} of {catalogCount} selected
            </span>
            {quickAccessPref.items !== null ? (
              <ErpButton
                type="button"
                variant="ghost"
                size="xs"
                onClick={() => onSetQuickAccessItems(null)}
                className="px-1.5 text-xs text-accent hover:bg-transparent hover:underline"
              >
                Restore defaults
              </ErpButton>
            ) : null}
          </div>

          <div className="space-y-6">
            {groupedQuickAccess.map((group) => (
              <section key={group.category} className="space-y-2">
                <h3 className="text-[11px] font-medium uppercase tracking-[0.05em] text-muted/85">
                  {group.category}
                </h3>
                <div className="divide-y divide-line/60 border-t border-line/60">
                  {group.items.map((item) => (
                    <QuickAccessCustomizeRow
                      key={item.href}
                      item={item}
                      checked={activeQuickAccessSet.has(item.href)}
                      onToggle={onToggleItem}
                    />
                  ))}
                </div>
              </section>
            ))}
          </div>
        </div>
      ) : (
        <div className="rounded-xl bg-bg/60 px-4 py-6 text-center text-xs text-muted ring-1 ring-line/60">
          Quick Access is hidden from your dashboard. Turn on the switch above to pick shortcuts.
        </div>
      )}
    </div>
  );
}
