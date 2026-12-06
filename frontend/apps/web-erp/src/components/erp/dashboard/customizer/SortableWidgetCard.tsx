"use client";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { DashboardColSpan, DashboardRowSpan } from "@japra/api-contract";
import { EyeOff, GripVertical } from "lucide-react";
import { useRef, useState } from "react";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  clampColSpanForWidget,
  clampRowSpan,
  COL_SPAN_LABELS,
  type DashboardWidgetDefinition,
  getAllowedSpansForWidget,
  ROW_SPAN_LABELS,
  XL_COL_SPAN_CLASS,
  XL_ROW_SPAN_CLASS,
} from "./types";

const ROW_DRAG_STEP_PX = 160;

type ResizeMode = "width" | "height" | "both";

interface SortableWidgetCardProps {
  widget: DashboardWidgetDefinition;
  colSpan: DashboardColSpan;
  rowSpan: DashboardRowSpan;
  gridRef: React.RefObject<HTMLDivElement | null>;
  onResize: (
    widgetId: string,
    patch: { colSpan?: DashboardColSpan; rowSpan?: DashboardRowSpan },
  ) => void;
  onHide: (widgetId: string) => void;
}

export function SortableWidgetCard({
  widget,
  colSpan,
  rowSpan,
  gridRef,
  onResize,
  onHide,
}: SortableWidgetCardProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: widget.id });

  const [resizeMode, setResizeMode] = useState<ResizeMode | null>(null);
  const [previewColSpan, setPreviewColSpan] = useState<DashboardColSpan | null>(null);
  const [previewRowSpan, setPreviewRowSpan] = useState<DashboardRowSpan | null>(null);
  const resizeStateRef = useRef<{
    mode: ResizeMode;
    startX: number;
    startY: number;
    startColSpan: DashboardColSpan;
    startRowSpan: DashboardRowSpan;
    colWidth: number;
    latestColSpan: DashboardColSpan;
    latestRowSpan: DashboardRowSpan;
  } | null>(null);

  const activeColSpan = previewColSpan ?? colSpan;
  const activeRowSpan = previewRowSpan ?? rowSpan;
  const isResizing = resizeMode !== null;
  const canResizeWidth = getAllowedSpansForWidget(widget).length > 1;

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition: isDragging ? undefined : transition,
  };

  function handleResizePointerDown(
    mode: ResizeMode,
    e: React.PointerEvent<HTMLDivElement>,
  ) {
    if (mode === "width" && !canResizeWidth) return;
    if (!gridRef.current) return;
    e.preventDefault();
    e.stopPropagation();

    const gridWidth = gridRef.current.getBoundingClientRect().width;
    if (gridWidth <= 0) return;

    const effectiveMode: ResizeMode =
      mode === "both" && !canResizeWidth ? "height" : mode;
    const colWidth = gridWidth / 12;

    resizeStateRef.current = {
      mode: effectiveMode,
      startX: e.clientX,
      startY: e.clientY,
      startColSpan: colSpan,
      startRowSpan: rowSpan,
      colWidth,
      latestColSpan: colSpan,
      latestRowSpan: rowSpan,
    };
    setResizeMode(effectiveMode);
    if (effectiveMode === "width" || effectiveMode === "both") {
      setPreviewColSpan(colSpan);
    }
    if (effectiveMode === "height" || effectiveMode === "both") {
      setPreviewRowSpan(rowSpan);
    }
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function handleResizePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const state = resizeStateRef.current;
    if (!state) return;

    if (state.mode === "width" || state.mode === "both") {
      const deltaX = e.clientX - state.startX;
      const deltaCols = deltaX / state.colWidth;
      const snappedCol = clampColSpanForWidget(
        Math.round(state.startColSpan + deltaCols),
        widget,
      );
      if (snappedCol !== state.latestColSpan) {
        state.latestColSpan = snappedCol;
        setPreviewColSpan(snappedCol);
      }
    }

    if (state.mode === "height" || state.mode === "both") {
      const deltaY = e.clientY - state.startY;
      const deltaRows = deltaY / ROW_DRAG_STEP_PX;
      const snappedRow = clampRowSpan(Math.round(state.startRowSpan + deltaRows));
      if (snappedRow !== state.latestRowSpan) {
        state.latestRowSpan = snappedRow;
        setPreviewRowSpan(snappedRow);
      }
    }
  }

  function handleResizePointerUp(e: React.PointerEvent<HTMLDivElement>) {
    const state = resizeStateRef.current;
    if (!state) return;
    resizeStateRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    const finalColSpan = state.latestColSpan;
    const finalRowSpan = state.latestRowSpan;
    setResizeMode(null);
    setPreviewColSpan(null);
    setPreviewRowSpan(null);

    const patch: { colSpan?: DashboardColSpan; rowSpan?: DashboardRowSpan } = {};
    if (finalColSpan !== colSpan) patch.colSpan = finalColSpan;
    if (finalRowSpan !== rowSpan) patch.rowSpan = finalRowSpan;
    if (patch.colSpan !== undefined || patch.rowSpan !== undefined) {
      onResize(widget.id, patch);
    }
  }

  const resizeBadgeText =
    resizeMode === "width"
      ? `${COL_SPAN_LABELS[activeColSpan]} · ${activeColSpan}/12 cols`
      : resizeMode === "height"
        ? `Height · ${ROW_SPAN_LABELS[activeRowSpan]}`
        : resizeMode === "both"
          ? `${COL_SPAN_LABELS[activeColSpan]} · ${ROW_SPAN_LABELS[activeRowSpan]} height`
          : null;

  return (
    <div
      ref={setNodeRef}
      style={style}
      data-widget-id={widget.id}
      className={`group/widget relative min-w-0 ${XL_COL_SPAN_CLASS[activeColSpan]} ${XL_ROW_SPAN_CLASS[activeRowSpan]} ${
        isDragging ? "z-[18] opacity-65" : ""
      } ${isResizing ? "z-[15]" : ""}`}
    >
      {/* Notion-style hover toolbar (desktop only, invisible at rest) */}
      <div
        className={`pointer-events-none absolute -top-2.5 left-3 right-3 z-10 hidden items-center justify-between transition-opacity duration-150 xl:flex ${
          isDragging || isResizing
            ? "opacity-100"
            : "opacity-0 group-hover/widget:opacity-100 focus-within:opacity-100"
        }`}
      >
        <div className="pointer-events-auto inline-flex items-center gap-1 rounded-full border border-line bg-surface/95 px-1.5 py-0.5 shadow-sm backdrop-blur-sm">
          <button
            type="button"
            aria-label={`Drag to reorder ${widget.title}`}
            title="Drag to reorder"
            className="inline-flex size-5 cursor-grab items-center justify-center rounded-full text-muted transition hover:bg-surface-2 hover:text-ink active:cursor-grabbing"
            {...attributes}
            {...listeners}
          >
            <GripVertical className="size-3.5" aria-hidden />
          </button>
          <span className="max-w-[160px] truncate pr-1 font-mono text-[10px] font-medium text-muted">
            {widget.title}
          </span>
        </div>

        <ErpButton
          type="button"
          variant="surface"
          size="xs"
          rounded="full"
          onClick={() => onHide(widget.id)}
          aria-label={`Hide ${widget.title}`}
          title="Hide widget"
          className="pointer-events-auto size-6 bg-surface/95 px-0 py-0 text-muted shadow-sm backdrop-blur-sm hover:border-danger/40 hover:bg-tint-peach hover:text-danger"
        >
          <EyeOff className="size-3" aria-hidden />
        </ErpButton>
      </div>

      {/* Widget content */}
      <div
        className={`h-full rounded-[20px] transition-shadow ${
          isDragging
            ? "ring-2 ring-accent/50 shadow-lg"
            : isResizing
              ? "ring-2 ring-accent/45"
              : ""
        }`}
      >
        {widget.render(activeColSpan)}
      </div>

      {/* Live dimension indicator badge while resizing */}
      {resizeBadgeText ? (
        <div className="pointer-events-none absolute right-4 top-3 z-[15] rounded-full bg-ink px-2.5 py-1 font-mono text-[11px] font-semibold text-surface shadow-md">
          {resizeBadgeText}
        </div>
      ) : null}

      {/* Notion-style right-edge width resize handle (desktop only) */}
      {canResizeWidth ? (
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label={`Resize ${widget.title} width`}
          title="Drag edge to resize width"
          onPointerDown={(e) => handleResizePointerDown("width", e)}
          onPointerMove={handleResizePointerMove}
          onPointerUp={handleResizePointerUp}
          onPointerCancel={handleResizePointerUp}
          className="group/resize-x absolute bottom-5 -right-2 top-5 z-10 hidden w-4 cursor-col-resize items-center justify-center xl:flex"
        >
          <span
            className={`h-10 w-1 rounded-full transition-all duration-150 ${
              resizeMode === "width" || resizeMode === "both"
                ? "h-14 w-1.5 bg-accent opacity-100"
                : "bg-line-strong opacity-0 group-hover/widget:opacity-70 group-hover/resize-x:h-14 group-hover/resize-x:w-1.5 group-hover/resize-x:bg-accent group-hover/resize-x:opacity-100"
            }`}
          />
        </div>
      ) : null}

      {/* Notion-style bottom-edge height resize handle (desktop only) */}
      <div
        role="separator"
        aria-orientation="horizontal"
        aria-label={`Resize ${widget.title} height`}
        title="Drag edge to resize height"
        onPointerDown={(e) => handleResizePointerDown("height", e)}
        onPointerMove={handleResizePointerMove}
        onPointerUp={handleResizePointerUp}
        onPointerCancel={handleResizePointerUp}
        className="group/resize-y absolute -bottom-2 left-6 right-6 z-10 hidden h-4 cursor-row-resize items-center justify-center xl:flex"
      >
        <span
          className={`h-1 w-10 rounded-full transition-all duration-150 ${
            resizeMode === "height" || resizeMode === "both"
              ? "h-1.5 w-14 bg-accent opacity-100"
              : "bg-line-strong opacity-0 group-hover/widget:opacity-70 group-hover/resize-y:h-1.5 group-hover/resize-y:w-14 group-hover/resize-y:bg-accent group-hover/resize-y:opacity-100"
          }`}
        />
      </div>

      {/* Bottom-right corner resize handle for simultaneous width & height drag (desktop only) */}
      <div
        role="separator"
        aria-label={`Resize ${widget.title} width and height`}
        title="Drag corner to resize width and height"
        onPointerDown={(e) => handleResizePointerDown("both", e)}
        onPointerMove={handleResizePointerMove}
        onPointerUp={handleResizePointerUp}
        onPointerCancel={handleResizePointerUp}
        className="group/resize-xy absolute -bottom-1.5 -right-1.5 z-10 hidden size-5 cursor-nwse-resize items-center justify-center xl:flex"
      >
        <span
          className={`size-2.5 rounded-br-md border-b-2 border-r-2 transition-all duration-150 ${
            resizeMode === "both"
              ? "border-accent opacity-100"
              : "border-line-strong opacity-0 group-hover/widget:opacity-75 group-hover/resize-xy:border-accent group-hover/resize-xy:opacity-100"
          }`}
        />
      </div>
    </div>
  );
}
