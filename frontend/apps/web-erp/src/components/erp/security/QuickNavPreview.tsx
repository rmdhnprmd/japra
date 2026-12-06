"use client";

import { ErpSolidIcon } from "@/components/erp/shared/ui/ErpSolidIcon";
import { cn } from "@/lib/utils";
import type { QuickNavIconKey } from "@/lib/workspace/nav/quickSlots";

export interface QuickNavPreviewItem {
  key: string;
  label: string;
  icon: QuickNavIconKey;
}

/**
 * Live 2x2 desktop sidebar and mobile bottom bar preview of chosen quick navigation slots.
 */
export function QuickNavPreview({
  routes,
}: {
  routes: ReadonlyArray<QuickNavPreviewItem>;
}) {
  return (
    <div className="grid gap-4 rounded-xl border border-line bg-surface-2/60 p-4 lg:grid-cols-2">
      <div className="space-y-2">
        <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">
          Desktop Sidebar Preview (2×2)
        </p>
        <div className="mx-auto max-w-[240px] rounded-2xl border border-line bg-[var(--sidebar-bg)] p-3">
          <div className="grid grid-cols-2 gap-2">
            {routes.map((tile, idx) => {
              const isSampleActive = idx === 0;
              return (
                <div
                  key={`${tile.key}-${idx}`}
                  className={cn(
                    "flex flex-col items-center justify-center gap-1.5 rounded-[14px] px-2.5 py-3 text-center",
                    isSampleActive
                      ? "bg-[var(--erp-lime)] text-[var(--erp-lime-ink)] shadow-sm"
                      : "border border-line bg-surface text-muted",
                  )}
                >
                  <ErpSolidIcon
                    name={tile.icon}
                    solid
                    className={cn(
                      "size-5",
                      isSampleActive ? "text-[var(--erp-lime-ink)]" : "text-ink",
                    )}
                  />
                  <span className="max-w-full truncate text-[11.5px] font-medium leading-tight">
                    {tile.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="space-y-2">
        <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">
          Mobile Bottom Bar Preview
        </p>
        <div className="flex h-full items-center justify-center pb-2">
          <div className="flex w-full max-w-[340px] items-center justify-between gap-1 rounded-full border border-line bg-surface px-2 py-1.5 shadow-sm">
            {routes.map((tile, idx) => {
              const isSampleActive = idx === 0;
              return (
                <div
                  key={`mob-${tile.key}-${idx}`}
                  className={cn(
                    "flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-full px-1.5 py-1.5 text-center",
                    isSampleActive ? "bg-[var(--erp-lime)]/25 text-ink" : "text-muted",
                  )}
                >
                  <ErpSolidIcon
                    name={tile.icon}
                    solid={isSampleActive}
                    className="size-4"
                  />
                  <span className="max-w-full truncate text-[10px] font-medium leading-tight">
                    {tile.label}
                  </span>
                </div>
              );
            })}
            <div className="flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-full px-1.5 py-1.5 text-center text-muted">
              <ErpSolidIcon name="menu" solid={false} className="size-4" />
              <span className="max-w-full truncate text-[10px] font-medium leading-tight">
                Menu
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
