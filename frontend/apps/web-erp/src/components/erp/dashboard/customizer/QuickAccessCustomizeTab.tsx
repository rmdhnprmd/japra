"use client";

import type { DashboardQuickAccessPreferenceDto } from "@japra/api-contract";
import { Check } from "lucide-react";
import { ErpButton, ErpSwitch } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSolidIcon } from "@/components/erp/shared/ui/ErpSolidIcon";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
import type { QuickAccessCatalogItem, QuickAccessCategory } from "./quickAccessCatalog";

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
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-bg p-3.5">
        <div>
          <p className="text-xs font-semibold text-ink">Show Quick Access on Dashboard</p>
          <p className="mt-0.5 text-[11px] text-muted">
            Display shortcut cards to your most-used ERP modules below your widgets.
          </p>
        </div>
        <ErpSwitch
          checked={quickAccessPref.enabled}
          onCheckedChange={onSetQuickAccessEnabled}
          ariaLabel="Show Quick Access on Dashboard"
        />
      </div>

      {quickAccessPref.enabled ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-muted">
              {activeQuickAccessSet.size} of {catalogCount} selected
            </span>
            {quickAccessPref.items !== null ? (
              <ErpButton
                type="button"
                variant="ghost"
                size="xs"
                onClick={() => onSetQuickAccessItems(null)}
                className="px-1.5 text-[11px] text-accent hover:bg-transparent hover:underline"
              >
                Use role defaults
              </ErpButton>
            ) : null}
          </div>

          {groupedQuickAccess.map((group) => (
            <div key={group.category} className="space-y-2">
              <h3 className="font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-muted">
                {group.category}
              </h3>
              <div className="space-y-1.5">
                {group.items.map((item) => {
                  const checked = activeQuickAccessSet.has(item.href);
                  return (
                    <button
                      key={item.href}
                      type="button"
                      aria-pressed={checked}
                      onClick={() => onToggleItem(item.href)}
                      className={`flex w-full items-center gap-3 rounded-2xl border p-2.5 text-left transition ${
                        checked
                          ? "border-accent/45 bg-surface shadow-2xs"
                          : "border-line bg-bg/50 hover:border-line-strong"
                      }`}
                    >
                      <span
                        className={`inline-flex size-8 shrink-0 items-center justify-center rounded-xl ${item.toneClass}`}
                      >
                        <ErpSolidIcon name={item.icon} solid className="size-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-ink">{item.title}</p>
                        <p className="truncate text-[11px] text-muted">{item.description}</p>
                      </div>
                      <span
                        className={`inline-flex size-5 shrink-0 items-center justify-center rounded-md border transition ${
                          checked
                            ? "border-accent bg-accent text-accent-ink"
                            : "border-line-strong bg-surface"
                        }`}
                      >
                        {checked ? <Check className="size-3" aria-hidden /> : null}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <ErpStatusBox
          variant="dashed"
          message="Quick Access is hidden from your dashboard. Turn on the switch above to pick shortcuts."
        />
      )}
    </div>
  );
}
