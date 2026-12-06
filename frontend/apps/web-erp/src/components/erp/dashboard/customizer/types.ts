import type {
  DashboardColSpan,
  DashboardRowSpan,
  DashboardWidgetLayoutItemDto,
} from "@japra/api-contract";
import type { ReactNode } from "react";

export type DashboardWidgetCategory =
  | "KPI & Sales"
  | "Operations"
  | "Finance"
  | "Inventory & Purchasing"
  | "People & Controls";

export interface DashboardWidgetDefinition {
  id: string;
  title: string;
  description?: string;
  category: DashboardWidgetCategory;
  defaultColSpan: DashboardColSpan;
  minColSpan: DashboardColSpan;
  maxColSpan: DashboardColSpan;
  /** Whether data/permission is currently available for this user/branch/addon */
  available: boolean;
  /** Render function receiving the active colSpan so cards can adapt layout (e.g. wide vs compact) */
  render: (colSpan: DashboardColSpan) => ReactNode;
}

export const ALLOWED_COL_SPANS: readonly DashboardColSpan[] = [3, 4, 6, 8, 9, 12];

export const ALLOWED_ROW_SPANS: readonly DashboardRowSpan[] = [1, 2, 3];

export const COL_SPAN_LABELS: Record<DashboardColSpan, string> = {
  3: "1/4",
  4: "1/3",
  6: "1/2",
  8: "2/3",
  9: "3/4",
  12: "Full",
};

export const ROW_SPAN_LABELS: Record<DashboardRowSpan, string> = {
  1: "1x",
  2: "2x",
  3: "3x",
};

/**
 * Explicit Tailwind class map so JIT compiler always emits every xl:col-span-* class.
 */
export const XL_COL_SPAN_CLASS: Record<DashboardColSpan, string> = {
  3: "md:col-span-1 xl:col-span-3",
  4: "md:col-span-1 xl:col-span-4",
  6: "md:col-span-2 xl:col-span-6",
  8: "md:col-span-2 xl:col-span-8",
  9: "md:col-span-2 xl:col-span-9",
  12: "md:col-span-2 xl:col-span-12",
};

/**
 * Explicit Tailwind class map for vertical bento row spans on desktop.
 * Includes min-height floors for 2x/3x so cards visibly grow even when alone in a row.
 */
export const XL_ROW_SPAN_CLASS: Record<DashboardRowSpan, string> = {
  1: "xl:row-span-1",
  2: "xl:row-span-2 xl:min-h-[420px]",
  3: "xl:row-span-3 xl:min-h-[640px]",
};

export function clampRowSpan(rawSpan: number | undefined): DashboardRowSpan {
  if (typeof rawSpan !== "number" || Number.isNaN(rawSpan)) return 1;
  if (rawSpan <= 1) return 1;
  if (rawSpan >= 3) return 3;
  return 2;
}

export function getAllowedSpansForWidget(widget: Pick<DashboardWidgetDefinition, "minColSpan" | "maxColSpan">): DashboardColSpan[] {
  return ALLOWED_COL_SPANS.filter(
    (span) => span >= widget.minColSpan && span <= widget.maxColSpan,
  );
}

export function clampColSpanForWidget(
  rawSpan: number,
  widget: Pick<DashboardWidgetDefinition, "minColSpan" | "maxColSpan" | "defaultColSpan">,
): DashboardColSpan {
  const valid = getAllowedSpansForWidget(widget);
  if (valid.length === 0) return widget.defaultColSpan;

  let closest = valid[0];
  let minDiff = Math.abs(rawSpan - closest);
  for (const step of valid) {
    const diff = Math.abs(rawSpan - step);
    if (diff < minDiff) {
      minDiff = diff;
      closest = step;
    }
  }
  return closest;
}

/**
 * Reconciles saved widget layout items with the live catalog definitions for the current view.
 * Preserves user order, strips unavailable/unknown widgets only at render time (keeping full
 * layout intact for persistence), and appends any newly introduced catalog widgets.
 */
export function resolveOrderedWidgets(
  definitions: DashboardWidgetDefinition[],
  savedLayout: DashboardWidgetLayoutItemDto[] | null,
): Array<{ definition: DashboardWidgetDefinition; layout: DashboardWidgetLayoutItemDto }> {
  const defMap = new Map<string, DashboardWidgetDefinition>();
  for (const def of definitions) {
    defMap.set(def.id, def);
  }

  const ordered: Array<{ definition: DashboardWidgetDefinition; layout: DashboardWidgetLayoutItemDto }> = [];
  const seen = new Set<string>();

  if (savedLayout && savedLayout.length > 0) {
    for (const item of savedLayout) {
      const def = defMap.get(item.id);
      if (!def || seen.has(item.id)) continue;
      seen.add(item.id);
      ordered.push({
        definition: def,
        layout: {
          id: def.id,
          visible: item.visible,
          col_span: clampColSpanForWidget(item.col_span, def),
          row_span: clampRowSpan(item.row_span),
        },
      });
    }
  }

  for (const def of definitions) {
    if (seen.has(def.id)) continue;
    seen.add(def.id);
    ordered.push({
      definition: def,
      layout: {
        id: def.id,
        visible: true,
        col_span: def.defaultColSpan,
        row_span: 1,
      },
    });
  }

  return ordered;
}
