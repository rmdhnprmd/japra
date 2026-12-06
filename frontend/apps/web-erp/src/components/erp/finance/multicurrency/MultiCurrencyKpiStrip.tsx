"use client";

import type { MultiCurrencyOverviewDto } from "@japra/api-contract";
import { ErpStatCard } from "@/components/erp/shared/ui/ErpStatCard";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatIdr } from "@/lib/workspace/formatters";

interface MultiCurrencyKpiStripProps {
  overview: MultiCurrencyOverviewDto;
}

export function MultiCurrencyKpiStrip({
  overview,
}: MultiCurrencyKpiStripProps) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <ErpStatCard
        label="Active Currencies"
        badge={
          <ErpStatusBadge tone="lavender">
            Base {overview.base_currency ?? "IDR"}
          </ErpStatusBadge>
        }
        value={overview.active_currencies_count}
        footer="Configured workspace currencies"
      />
      <ErpStatCard
        label="Exchange Rates"
        value={overview.exchange_rates_count}
        footer="Effective-dated rate records"
      />
      <ErpStatCard
        label="Open FX Positions"
        badge={
          overview.open_fx_positions_count > 0 ? (
            <ErpStatusBadge tone="warning">Open</ErpStatusBadge>
          ) : (
            <ErpStatusBadge tone="mint">Clear</ErpStatusBadge>
          )
        }
        value={overview.open_fx_positions_count}
        valueClassName={
          overview.open_fx_positions_count > 0 ? "text-warning-ink" : undefined
        }
        footer="Unsettled foreign AR/AP exposures"
      />
      <ErpStatCard
        label="Realized FX Net (IDR)"
        badge={
          <ErpStatusBadge
            tone={overview.realized_fx_net_idr >= 0 ? "mint" : "danger"}
          >
            {overview.realized_fx_net_idr >= 0 ? "Gain" : "Loss"}
          </ErpStatusBadge>
        }
        value={formatIdr(overview.realized_fx_net_idr)}
        valueClassName={`text-xl ${
          overview.realized_fx_net_idr >= 0
            ? "text-positive"
            : "text-danger-ink"
        }`}
        footer="PSAK 10 settled FX gain/loss"
      />
    </div>
  );
}
