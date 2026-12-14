"use client";

import type {
  DashboardColSpan,
  DashboardRowSpan,
  DashboardWidgetLayoutItemDto,
} from "@japra/api-contract";
import { useState } from "react";
import { ErpSearchInput } from "@/components/erp/shared/forms/ErpSearchInput";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
import type { DashboardWidgetCategory, DashboardWidgetDefinition } from "./types";
import { WidgetCustomizeRow } from "./WidgetCustomizeRow";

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
  const [expandedWidgetId, setExpandedWidgetId] = useState<string | null>(null);

  function handleToggleWidget(widgetId: string, visible: boolean) {
    if (!visible && expandedWidgetId === widgetId) {
      setExpandedWidgetId(null);
    }
    onToggleWidget(widgetId, visible);
  }

  return (
    <div className="space-y-5">
      <ErpSearchInput
        id="dashboard-customize-widget-search"
        name="widget_search"
        variant="underline"
        aria-label="Filter dashboard widgets"
        value={searchQuery}
        onChange={(e) => onSearchChange(e.target.value)}
        placeholder="Filter widgets..."
      />

      {groupedWidgets.length === 0 ? (
        <ErpStatusBox
          variant="dashed"
          message={`No widgets match "${searchQuery}".`}
        />
      ) : (
        <div className="space-y-6">
          {groupedWidgets.map((group) => (
            <section key={group.category} className="space-y-2">
              <h3 className="text-[11px] font-medium uppercase tracking-[0.05em] text-muted/85">
                {group.category}
              </h3>
              <div className="divide-y divide-line/60 border-t border-line/60">
                {group.items.map(({ definition, layout }) => (
                  <WidgetCustomizeRow
                    key={definition.id}
                    definition={definition}
                    layout={layout}
                    expanded={expandedWidgetId === definition.id}
                    onToggleExpand={() =>
                      setExpandedWidgetId((prev) =>
                        prev === definition.id ? null : definition.id,
                      )
                    }
                    onToggleWidget={handleToggleWidget}
                    onResizeWidget={onResizeWidget}
                  />
                ))}
              </div>
            </section>
          ))}

          <p className="pt-1 text-[11px] leading-relaxed text-muted/80">
            Tip: Hover any card on desktop to drag or resize directly.
          </p>
        </div>
      )}
    </div>
  );
}
