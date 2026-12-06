"use client";

import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  rectSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
} from "@dnd-kit/sortable";
import type {
  DashboardColSpan,
  DashboardRowSpan,
  DashboardWidgetLayoutItemDto,
} from "@japra/api-contract";
import { SlidersHorizontal } from "lucide-react";
import { useMemo, useRef } from "react";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { SortableWidgetCard } from "./SortableWidgetCard";
import { type DashboardWidgetDefinition, resolveOrderedWidgets } from "./types";

interface CustomizableBentoGridProps {
  definitions: DashboardWidgetDefinition[];
  savedLayout: DashboardWidgetLayoutItemDto[] | null;
  onReorder: (activeId: string, overId: string) => void;
  onResize: (
    widgetId: string,
    patch: { colSpan?: DashboardColSpan; rowSpan?: DashboardRowSpan },
  ) => void;
  onHideWidget: (widgetId: string) => void;
  onOpenCustomize: () => void;
}

export function CustomizableBentoGrid({
  definitions,
  savedLayout,
  onReorder,
  onResize,
  onHideWidget,
  onOpenCustomize,
}: CustomizableBentoGridProps) {
  const gridRef = useRef<HTMLDivElement | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const visibleWidgets = useMemo(() => {
    const resolved = resolveOrderedWidgets(definitions, savedLayout);
    return resolved.filter((entry) => entry.definition.available && entry.layout.visible);
  }, [definitions, savedLayout]);

  const itemIds = useMemo(
    () => visibleWidgets.map((entry) => entry.definition.id),
    [visibleWidgets],
  );

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    onReorder(String(active.id), String(over.id));
  }

  if (visibleWidgets.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-[20px] border border-dashed border-line-strong bg-surface/70 px-6 py-12 text-center">
        <span className="inline-flex size-10 items-center justify-center rounded-2xl bg-tint-sky text-[var(--tint-ink-sky)]">
          <SlidersHorizontal className="size-5" aria-hidden />
        </span>
        <h3 className="mt-3 text-sm font-semibold text-ink">No dashboard widgets visible</h3>
        <p className="mt-1 max-w-sm text-xs text-muted">
          You have hidden all widgets for this view. Open Customize Dashboard to pick the widgets you need.
        </p>
        <ErpButton
          type="button"
          variant="primary"
          size="sm"
          rounded="full"
          onClick={onOpenCustomize}
          className="mt-4"
        >
          Customize Dashboard
        </ErpButton>
      </div>
    );
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={handleDragEnd}
    >
      <SortableContext items={itemIds} strategy={rectSortingStrategy}>
        <div
          ref={gridRef}
          className="grid grid-cols-1 items-start gap-4 md:grid-cols-2 xl:grid-cols-12 xl:items-stretch xl:grid-flow-row-dense"
        >
          {visibleWidgets.map(({ definition, layout }) => (
            <SortableWidgetCard
              key={definition.id}
              widget={definition}
              colSpan={layout.col_span}
              rowSpan={layout.row_span}
              gridRef={gridRef}
              onResize={onResize}
              onHide={onHideWidget}
            />
          ))}
        </div>
      </SortableContext>
    </DndContext>
  );
}
