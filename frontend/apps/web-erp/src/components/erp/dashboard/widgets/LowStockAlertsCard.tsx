import { ErpActionRowCard, type ErpActionRowItem } from "./ErpActionRowCard";

export interface CriticalStockAlertItem {
  product_id: string;
  name: string;
  sku: string;
  on_hand_qty: number;
  min_reorder_level: number;
}

/**
 * Maps critical stock items into action-row items, distinguishing positive, zero, and negative stock.
 */
export function mapCriticalStockToActionRows(
  items: readonly CriticalStockAlertItem[],
  itemHref = "/inventory/products",
): ErpActionRowItem[] {
  return items.map((item) => {
    const isNegative = item.on_hand_qty < 0;
    const isZero = item.on_hand_qty === 0;
    const ratio =
      item.on_hand_qty > 0 && item.min_reorder_level > 0
        ? (item.on_hand_qty / item.min_reorder_level) * 100
        : 0;

    return {
      id: item.product_id,
      primary: item.name,
      secondary: item.sku,
      value: `${item.on_hand_qty} / ${item.min_reorder_level}`,
      valueClassName: item.on_hand_qty <= 0 ? "text-danger-ink" : undefined,
      statusLabel: isNegative ? "Minus · Reconcile" : isZero ? "Out of Stock" : undefined,
      statusTone: isNegative ? "danger" : isZero ? "peach" : undefined,
      toneColorVar: item.on_hand_qty <= 0 ? "var(--erp-coral)" : "var(--erp-tangerine)",
      progressPct: ratio,
      progressTrackClassName: isNegative
        ? "bg-danger-soft"
        : isZero
          ? "bg-tint-peach"
          : undefined,
      href: itemHref,
    };
  });
}

interface LowStockAlertsCardProps {
  items: readonly CriticalStockAlertItem[];
  count?: number;
  headerHref?: string;
  itemHref?: string;
  emptyCaption?: string;
}

/**
 * Shared low stock alerts widget that renders critical stock items with zero/negative-stock states.
 */
export function LowStockAlertsCard({
  items,
  count,
  headerHref = "/inventory/products",
  itemHref = "/inventory/products",
  emptyCaption = "All tracked SKUs sit above reorder levels.",
}: LowStockAlertsCardProps) {
  return (
    <ErpActionRowCard
      title="Low Stock Alerts"
      icon="inventory"
      iconToneClass="bg-tint-peach text-[var(--tint-ink-peach)]"
      count={count ?? items.length}
      headerHref={headerHref}
      items={mapCriticalStockToActionRows(items, itemHref)}
      emptyCaption={emptyCaption}
    />
  );
}
