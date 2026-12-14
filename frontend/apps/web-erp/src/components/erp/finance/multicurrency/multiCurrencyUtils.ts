import type {
  ExchangeRateSource,
  FxTransactionRecord,
} from "@japra/api-contract";
import type { ErpSegmentedOption } from "@/components/erp/shared/forms/ErpSegmentedControl";

export const EXCHANGE_RATE_SOURCE_LABELS: Record<ExchangeRateSource, string> = {
  BI_JISDOR: "BI JISDOR",
  MANUAL: "Manual",
  API: "API Feed",
};

export type ExchangeRateSourceFilter = "ALL" | ExchangeRateSource;

export const EXCHANGE_RATE_SOURCE_OPTIONS: ReadonlyArray<
  ErpSegmentedOption<ExchangeRateSourceFilter>
> = [
  { value: "ALL", label: "All" },
  { value: "BI_JISDOR", label: "BI JISDOR" },
  { value: "MANUAL", label: "Manual" },
  { value: "API", label: "API" },
];

export type FxStatusFilter = "ALL" | "OPEN" | "SETTLED";

export const FX_STATUS_OPTIONS: ReadonlyArray<
  ErpSegmentedOption<FxStatusFilter>
> = [
  { value: "ALL", label: "All" },
  { value: "OPEN", label: "Open" },
  { value: "SETTLED", label: "Settled" },
];

export function formatPresentationCurrency(
  value: number,
  currencyCode: string,
): string {
  const normalized = currencyCode.toUpperCase();
  const sign = value < 0 ? "-" : "";
  const abs = Math.abs(value);
  if (normalized === "IDR") {
    const formatted = new Intl.NumberFormat("id-ID", {
      maximumFractionDigits: 0,
    }).format(abs);
    return `${sign}Rp ${formatted}`;
  }
  const formatted = new Intl.NumberFormat("id-ID", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(abs);
  return `${sign}${normalized} ${formatted}`;
}

export function formatRateId(rate: number): string {
  return new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: Number.isInteger(rate) ? 0 : 4,
  }).format(rate);
}

export function formatForeignAmount(
  amount: number,
  currencyCode: string,
): string {
  const formatted = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
  return `${formatted} ${currencyCode.toUpperCase()}`;
}

export function estimateRealizedFxGainLoss(
  tx: FxTransactionRecord,
  settlementRate: number,
): number {
  const settlementBase = tx.foreign_amount * settlementRate;
  return tx.direction === "AR"
    ? settlementBase - tx.booking_base_amount
    : tx.booking_base_amount - settlementBase;
}

export function pluralize(
  count: number,
  singular: string,
  plural = `${singular}s`,
): string {
  return `${count} ${count === 1 ? singular : plural}`;
}
