"use client";

import type { SalesChannelsOverviewResponse } from "@japra/api-contract";
import { ErpStatCard } from "@/components/erp/shared/ui/ErpStatCard";

interface SalesChannelsKpiGridProps {
  summary: SalesChannelsOverviewResponse["summary"];
}

export function SalesChannelsKpiGrid({ summary }: SalesChannelsKpiGridProps) {
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
      <ErpStatCard
        label="Connected Stores"
        value={summary.connected_count}
        footer="Active marketplace feeds"
      />
      <ErpStatCard
        label="Mapped SKUs"
        value={summary.mapping_count}
        footer="External to ERP catalog links"
      />
      <ErpStatCard
        label="Unmapped SKU Hold"
        value={summary.unmapped_hold_orders}
        valueClassName={summary.unmapped_hold_orders > 0 ? "text-warning-ink" : undefined}
        footer="Awaiting SKU mapping"
      />
      <ErpStatCard
        label="OOS Conflicts"
        value={summary.oos_conflict_orders}
        valueClassName={summary.oos_conflict_orders > 0 ? "text-danger-ink" : undefined}
        footer="Insufficient branch stock"
      />
    </div>
  );
}
