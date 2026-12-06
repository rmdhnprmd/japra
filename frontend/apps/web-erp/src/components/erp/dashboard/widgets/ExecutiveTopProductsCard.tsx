"use client";

import { useState } from "react";
import type { DashboardTopProductsDto } from "@japra/api-contract";
import { formatCompactIdr, formatIdr } from "@/lib/workspace/formatters";
import { InlineButtonTabBar } from "../../shared/navigation/ErpInlineTabBar";
import { ErpLegendDot } from "../../shared/ui/ErpLegendDot";
import { ErpProgressBar } from "../../shared/ui/ErpProgressBar";
import { ErpBentoCard } from "./ErpBentoCard";
import { ErpQueueEmpty } from "./ErpQueuePrimitives";

const CATEGORY_COLORS = [
  "var(--erp-lime)",
  "var(--accent)",
  "var(--erp-sky)",
  "var(--erp-tangerine)",
];

const TOP_PRODUCT_TABS = [
  { key: "products", label: "Products" },
  { key: "categories", label: "Categories" },
] as const;

export function ExecutiveTopProductsCard({ data }: { data: DashboardTopProductsDto }) {
  const [tab, setTab] = useState<"products" | "categories">("products");
  const maxProductRev = Math.max(1, ...data.products.map((p) => p.revenue));
  const maxCategoryRev = Math.max(1, ...data.categories.map((c) => c.revenue));

  return (
    <ErpBentoCard
      title="Top Selling · 30d"
      subtitle={`POS + B2B · ${formatCompactIdr(data.total_revenue)}`}
      icon="sales"
      iconToneClass="bg-tint-mint text-[var(--tint-ink-mint)]"
      headerRight={
        <InlineButtonTabBar
          items={TOP_PRODUCT_TABS}
          activeKey={tab}
          onChange={setTab}
          ariaLabel="Top selling view"
          size="sm"
          tone="surface"
        />
      }
      justifyBetween
    >
      <div className="mt-4 flex-1 space-y-2">
        {tab === "products" ? (
          data.products.length === 0 ? (
            <ErpQueueEmpty message="No product sales recorded in the last 30 days." />
          ) : (
            data.products.map((item, idx) => {
              const barPct = item.revenue > 0 ? (item.revenue / maxProductRev) * 100 : 0;
              return (
                <div
                  key={item.product_id}
                  className="rounded-[14px] border border-line bg-surface-2/40 px-3.5 py-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-medium text-ink">
                        <span className="mr-1.5 font-mono text-[11px] tabular-nums text-muted">
                          {idx + 1}.
                        </span>
                        {item.name}
                      </p>
                      <p className="truncate font-mono text-[10.5px] text-muted">
                        {item.sku} · {item.category_name} · {item.qty_sold.toLocaleString()} sold
                      </p>
                    </div>
                    <div className="shrink-0 text-right font-mono tabular-nums">
                      <p
                        className="text-[12px] font-medium text-ink"
                        title={formatIdr(item.revenue)}
                      >
                        {formatCompactIdr(item.revenue)}
                      </p>
                      <p className="text-[10px] text-muted">{item.share_pct.toFixed(1)}%</p>
                    </div>
                  </div>
                  <ErpProgressBar
                    value={barPct}
                    minVisiblePercent={4}
                    height="xs"
                    trackTone="heatmap"
                    barColor={idx === 0 ? "var(--erp-lime)" : "var(--accent)"}
                    hideEmptyFill
                    barClassName="duration-500 ease-out"
                    className="mt-1.5"
                  />
                </div>
              );
            })
          )
        ) : data.categories.length === 0 ? (
          <ErpQueueEmpty message="No category sales recorded in the last 30 days." />
        ) : (
          data.categories.map((cat, idx) => {
            const barPct = cat.revenue > 0 ? (cat.revenue / maxCategoryRev) * 100 : 0;
            const color = CATEGORY_COLORS[idx % CATEGORY_COLORS.length];
            return (
              <div
                key={cat.category_id}
                className="rounded-[14px] border border-line bg-surface-2/40 px-3.5 py-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <ErpLegendDot color={color} />
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-medium text-ink">{cat.name}</p>
                      <p className="font-mono text-[10.5px] tabular-nums text-muted">
                        {cat.items_sold.toLocaleString()} units
                      </p>
                    </div>
                  </div>
                  <div className="shrink-0 text-right font-mono tabular-nums">
                    <p
                      className="text-[12px] font-medium text-ink"
                      title={formatIdr(cat.revenue)}
                    >
                      {formatCompactIdr(cat.revenue)}
                    </p>
                    <p className="text-[10px] text-muted">{cat.share_pct.toFixed(1)}%</p>
                  </div>
                </div>
                <ErpProgressBar
                  value={barPct}
                  minVisiblePercent={4}
                  height="xs"
                  trackTone="heatmap"
                  barColor={color}
                  hideEmptyFill
                  barClassName="duration-500 ease-out"
                  className="mt-1.5"
                />
              </div>
            );
          })
        )}
      </div>
    </ErpBentoCard>
  );
}
