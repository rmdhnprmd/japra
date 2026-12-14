import type { MultiCurrencyOverviewDto } from "@japra/api-contract";
import { pluralize } from "@/components/erp/finance/multicurrency/multiCurrencyUtils";
import {
  ErpSummaryStrip,
  type ErpSummaryFigure,
} from "@/components/erp/shared/ui/ErpSummaryStrip";
import { formatIdr } from "@/lib/workspace/formatters";

interface MultiCurrencySummaryStripProps {
  overview: MultiCurrencyOverviewDto;
  foreignCount: number;
}

/**
 * Quiet statement-style multi-currency overview: realized PSAK 10 FX net
 * impact as the headline figure, paired with active currencies, effective-dated
 * rate records, and open FX exposures.
 */
export function MultiCurrencySummaryStrip({
  overview,
  foreignCount,
}: MultiCurrencySummaryStripProps) {
  const baseCurrency = overview.base_currency || "IDR";

  const realizedClass =
    overview.realized_fx_net_idr > 0
      ? "text-positive"
      : overview.realized_fx_net_idr < 0
        ? "text-danger"
        : "text-ink";

  const figures: ErpSummaryFigure[] = [
    {
      key: "active-currencies",
      label: "Active currencies",
      value: overview.active_currencies_count,
      hint: `Base ${baseCurrency} · ${pluralize(foreignCount, "foreign currency", "foreign currencies")}`,
    },
    {
      key: "exchange-rates",
      label: "Exchange rates",
      value: overview.exchange_rates_count,
      hint: "Effective-dated rate records",
    },
    {
      key: "open-fx-positions",
      label: "Open FX positions",
      value: overview.open_fx_positions_count,
      tone: overview.open_fx_positions_count > 0 ? "warning" : "default",
      hint:
        overview.revaluation_runs_count > 0
          ? `${pluralize(overview.revaluation_runs_count, "revaluation run")} posted`
          : "Unsettled AR/AP exposures",
    },
  ];

  return (
    <ErpSummaryStrip
      ariaLabel="Multi-currency and FX overview"
      primary={{
        label: `Realized FX net (${baseCurrency})`,
        value: <span className={realizedClass}>{formatIdr(overview.realized_fx_net_idr)}</span>,
        hint: `PSAK 10 settled gain/loss · Base ${baseCurrency}`,
      }}
      figures={figures}
    />
  );
}
