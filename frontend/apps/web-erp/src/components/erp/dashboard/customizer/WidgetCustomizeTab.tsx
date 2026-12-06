"use client";

import type {
  DashboardColSpan,
  DashboardRowSpan,
  DashboardWidgetLayoutItemDto,
} from "@japra/api-contract";
import { ErpButton, ErpSwitch } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSearchInput } from "@/components/erp/shared/forms/ErpSearchInput";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
import {
  ALLOWED_ROW_SPANS,
  COL_SPAN_LABELS,
  getAllowedSpansForWidget,
  ROW_SPAN_LABELS,
  type DashboardWidgetCategory,
  type DashboardWidgetDefinition,
} from "./types";

interface WidgetGroup {
  category: DashboardWidgetCategory;
  items: Array<{
    definition: DashboardWidgetDefinition;
    layout: DashboardWidgetLayoutItemDto;
  }>;
}

interface WidgetCustomizeTabProps {
  searchQuery: string;
  groupedWidgets: ReadonlyArray<WidgetGroup>;
  onSearchChange: (value: string) => void;
  onToggleWidget: (widgetId: string, visible: boolean) => void;
  onResizeWidget: (
    widgetId: string,
    patch: { colSpan?: DashboardColSpan; rowSpan?: DashboardRowSpan },
  ) => void;
}

/**
 * Widget catalog tab inside `DashboardCustomizeDrawer` for toggling visibility and grid spans.
 */
export function WidgetCustomizeTab({
  searchQuery,
  groupedWidgets,
  onSearchChange,
  onToggleWidget,
  onResizeWidget,
}: WidgetCustomizeTabProps) {
  return (
    <div className="space-y-4">
      <ErpSearchInput
        id="dashboard-customize-widget-search"
        name="widget_search"
        variant="bare"
        aria-label="Search dashboard widgets"
        value={searchQuery}
        onChange={(e) => onSearchChange(e.target.value)}
        placeholder="Search widgets..."
        containerClassName="gap-2 rounded-xl border border-line bg-bg px-3 py-2 text-xs transition hover:border-line-strong focus-within:border-accent"
        className="text-xs"
        iconClassName="size-3.5"
      />

      {groupedWidgets.length === 0 ? (
        <ErpStatusBox
          variant="dashed"
          message={`No widgets match "${searchQuery}".`}
        />
      ) : (
        groupedWidgets.map((group) => (
          <div key={group.category} className="space-y-2">
            <h3 className="font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-muted">
              {group.category}
            </h3>
            <div className="space-y-2">
              {group.items.map(({ definition, layout }) => {
                const allowedSpans = getAllowedSpansForWidget(definition);
                return (
                  <div
                    key={definition.id}
                    className={`rounded-2xl border p-3 transition ${
                      layout.visible
                        ? "border-line bg-surface"
                        : "border-line/70 bg-bg/60 opacity-80"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-ink">{definition.title}</p>
                        {definition.description ? (
                          <p className="mt-0.5 text-[11px] leading-snug text-muted">
                            {definition.description}
                          </p>
                        ) : null}
                      </div>

                      <ErpSwitch
                        checked={layout.visible}
                        onCheckedChange={(visible) => onToggleWidget(definition.id, visible)}
                        ariaLabel={`Toggle ${definition.title}`}
                      />
                    </div>

                    {layout.visible ? (
                      <div className="mt-2.5 space-y-1.5 border-t border-line/70 pt-2">
                        {allowedSpans.length > 1 ? (
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[10px] text-muted">Width</span>
                            <div className="flex flex-wrap items-center gap-1">
                              {allowedSpans.map((span) => {
                                const selected = layout.col_span === span;
                                return (
                                  <ErpButton
                                    key={span}
                                    type="button"
                                    variant={selected ? "cta" : "surface"}
                                    size="xs"
                                    rounded="full"
                                    aria-pressed={selected}
                                    onClick={() => onResizeWidget(definition.id, { colSpan: span })}
                                    className="px-2 py-0.5 font-mono text-[10px]"
                                  >
                                    {COL_SPAN_LABELS[span]}
                                  </ErpButton>
                                );
                              })}
                            </div>
                          </div>
                        ) : null}

                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[10px] text-muted">Height</span>
                          <div className="flex flex-wrap items-center gap-1">
                            {ALLOWED_ROW_SPANS.map((span) => {
                              const selected = layout.row_span === span;
                              return (
                                <ErpButton
                                  key={span}
                                  type="button"
                                  variant={selected ? "cta" : "surface"}
                                  size="xs"
                                  rounded="full"
                                  aria-pressed={selected}
                                  onClick={() => onResizeWidget(definition.id, { rowSpan: span })}
                                  className="px-2 py-0.5 font-mono text-[10px]"
                                >
                                  {ROW_SPAN_LABELS[span]}
                                </ErpButton>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        ))
      )}
    </div>
  );
}
