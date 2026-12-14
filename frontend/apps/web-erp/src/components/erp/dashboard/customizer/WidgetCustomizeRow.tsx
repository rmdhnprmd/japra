"use client";

import type {
  DashboardColSpan,
  DashboardRowSpan,
  DashboardWidgetLayoutItemDto,
} from "@japra/api-contract";
import { ChevronDown } from "lucide-react";
import {
  ErpSegmentedControl,
  ErpSwitch,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { cn } from "@/lib/utils";
import {
  ALLOWED_ROW_SPANS,
  COL_SPAN_LABELS,
  getAllowedSpansForWidget,
  ROW_SPAN_LABELS,
  type DashboardWidgetDefinition,
} from "./types";

interface WidgetCustomizeRowProps {
  definition: DashboardWidgetDefinition;
  layout: DashboardWidgetLayoutItemDto;
  expanded: boolean;
  onToggleExpand: () => void;
  onToggleWidget: (widgetId: string, visible: boolean) => void;
  onResizeWidget: (
    widgetId: string,
    patch: { colSpan?: DashboardColSpan; rowSpan?: DashboardRowSpan },
  ) => void;
}

/**
 * Hairline widget preference row with progressive disclosure for bento width and height controls.
 */
export function WidgetCustomizeRow({
  definition,
  layout,
  expanded,
  onToggleExpand,
  onToggleWidget,
  onResizeWidget,
}: WidgetCustomizeRowProps) {
  const allowedSpans = getAllowedSpansForWidget(definition);

  return (
    <div className={cn("py-3.5 transition-opacity", !layout.visible && "opacity-55")}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-medium leading-snug text-ink">{definition.title}</p>
          {definition.description ? (
            <p className="mt-0.5 text-xs leading-relaxed text-muted">{definition.description}</p>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center gap-2 pt-0.5">
          {layout.visible ? (
            <button
              type="button"
              aria-expanded={expanded}
              aria-label={`Resize ${definition.title}`}
              onClick={onToggleExpand}
              className={cn(
                "inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium tabular-nums transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                expanded
                  ? "border-ink/25 bg-surface-2 text-ink"
                  : "border-line bg-bg/80 text-muted hover:border-line-strong hover:text-ink",
              )}
            >
              <span>
                {COL_SPAN_LABELS[layout.col_span]} · {ROW_SPAN_LABELS[layout.row_span]}
              </span>
              <ChevronDown
                className={cn("size-3 transition-transform duration-150", expanded && "rotate-180")}
                aria-hidden
              />
            </button>
          ) : null}

          <ErpSwitch
            checked={layout.visible}
            onCheckedChange={(visible) => onToggleWidget(definition.id, visible)}
            ariaLabel={`Toggle ${definition.title}`}
          />
        </div>
      </div>

      {layout.visible && expanded ? (
        <div className="mt-3 space-y-2.5 rounded-xl bg-bg/75 p-3 ring-1 ring-line/60">
          {allowedSpans.length > 1 ? (
            <div className="grid grid-cols-[52px_1fr] items-center gap-3">
              <span className="text-[11px] font-medium text-muted">Width</span>
              <ErpSegmentedControl
                size="sm"
                ariaLabel={`${definition.title} width`}
                options={allowedSpans.map((span) => ({
                  value: span,
                  label: COL_SPAN_LABELS[span],
                }))}
                value={layout.col_span}
                onChange={(colSpan) => onResizeWidget(definition.id, { colSpan })}
              />
            </div>
          ) : null}

          <div className="grid grid-cols-[52px_1fr] items-center gap-3">
            <span className="text-[11px] font-medium text-muted">Height</span>
            <ErpSegmentedControl
              size="sm"
              ariaLabel={`${definition.title} height`}
              options={ALLOWED_ROW_SPANS.map((span) => ({
                value: span,
                label: ROW_SPAN_LABELS[span],
              }))}
              value={layout.row_span}
              onChange={(rowSpan) => onResizeWidget(definition.id, { rowSpan })}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}
