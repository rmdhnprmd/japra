"use client";

import type {
  DocumentTraceDto,
  DocumentTraceReminderDto,
  DocumentTraceStepDto,
} from "@japra/api-contract";
import { Fragment, useCallback, useMemo, useState } from "react";
import { ErpSlaWidget } from "@/components/erp/shared/sla/ErpSlaWidget";
import { cn } from "@/lib/utils";
import { DocumentTraceDesktopPipeline } from "./trace/DocumentTraceDesktopPipeline";
import { DocumentTraceExplainerStrip } from "./trace/DocumentTraceExplainerStrip";
import { DocumentTraceMobileTimeline } from "./trace/DocumentTraceMobileTimeline";
import {
  getReminderCacheKey,
  resolveTraceHeaderContext,
} from "./trace/documentTraceConfig";
import { useDocumentTraceMotion } from "./trace/useDocumentTraceMotion";

interface ErpDocumentTraceWidgetProps {
  trace: DocumentTraceDto;
  title?: string;
  variant?: "card" | "sheet";
  className?: string;
}

/**
 * Generic, GPU-optimized GSAP + SVG Document Trace motion-explainer widget.
 * Driven purely by `DocumentTraceDto` so any ERP module (Purchasing, Sales, Inventory, Finance)
 * can visualize end-to-end document lifecycle progress.
 */
export function ErpDocumentTraceWidget({
  trace,
  title = "Document Trace",
  variant = "card",
  className,
}: ErpDocumentTraceWidgetProps) {
  const [selection, setSelection] = useState<{ docId: string; key: string } | null>(null);
  const [reminderOverrides, setReminderOverrides] = useState<
    Record<string, DocumentTraceReminderDto>
  >({});

  const handleReminded = useCallback((updated: DocumentTraceReminderDto) => {
    const cacheKey = getReminderCacheKey(updated);
    setReminderOverrides((prev) => ({ ...prev, [cacheKey]: updated }));
  }, []);

  const selectedKey =
    selection?.docId === trace.current_document_id
      ? selection.key
      : trace.current_stage_key || trace.steps[0]?.key || "";

  const setSelectedKey = useCallback(
    (key: string) => {
      setSelection({ docId: trace.current_document_id, key });
    },
    [trace.current_document_id],
  );

  const selectedStep: DocumentTraceStepDto | undefined = useMemo(
    () => trace.steps.find((s) => s.key === selectedKey) ?? trace.steps[0],
    [selectedKey, trace.steps],
  );

  const header = useMemo(() => resolveTraceHeaderContext(trace, title), [trace, title]);

  const { containerRef, explainerRef } = useDocumentTraceMotion({
    trace,
    selectedKey,
  });

  const activeReminder = useMemo(() => {
    const baseReminder = selectedStep?.reminder ?? null;
    if (!baseReminder) return null;
    const cacheKey = getReminderCacheKey(baseReminder);
    return reminderOverrides[cacheKey] ?? baseReminder;
  }, [reminderOverrides, selectedStep]);

  const isSheet = variant === "sheet";
  const clampedProgress = Math.max(0, Math.min(100, trace.progress_percent));

  const traceCard = (
    <section
      ref={containerRef}
      aria-label={title}
      className={cn(
        "relative isolate overflow-hidden",
        isSheet
          ? "py-1"
          : "rounded-[20px] border border-line bg-surface px-5 py-6 sm:px-8 sm:py-7",
        className,
      )}
    >
      {/* Subtle ambient top-right accent glow (card variant) */}
      {!isSheet ? (
        <div
          aria-hidden
          className="pointer-events-none absolute -top-40 -right-24 h-72 w-[420px] rounded-full opacity-90"
          style={{
            background:
              "radial-gradient(ellipse at center, color-mix(in srgb, var(--accent) 10%, transparent) 0%, transparent 70%)",
          }}
        />
      ) : null}

      {/* Header */}
      <div className="relative flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-mono text-[10.5px] font-medium uppercase tracking-[0.22em] text-accent">
              {header.eyebrow}
            </p>
            {trace.flow_variant === "standalone" ? (
              <span className="inline-flex items-center rounded-full border border-amber-500/35 bg-amber-500/[0.08] px-2.5 py-0.5 text-[11px] font-medium leading-none text-amber-700 dark:text-amber-300">
                Direct Flow
              </span>
            ) : null}
          </div>

          {header.summarySegments.length > 0 ? (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted">
              {header.summarySegments.map((segment, idx) => (
                <Fragment key={`${segment}-${idx}`}>
                  {idx > 0 ? (
                    <span aria-hidden className="h-3 w-px bg-line-strong/80" />
                  ) : null}
                  <span>{segment}</span>
                </Fragment>
              ))}
            </div>
          ) : null}
        </div>

        {/* Progress Summary */}
        <div className="w-full shrink-0 sm:w-[220px]">
          <div className="flex items-baseline justify-between gap-3 sm:justify-end">
            <span className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-muted">
              Stage {header.stageNumber} of {header.totalStages}
            </span>
            <span
              className={cn(
                "font-semibold leading-none tracking-tight tabular-nums text-ink",
                isSheet ? "text-2xl sm:text-[26px]" : "text-[26px] sm:text-[32px]",
              )}
            >
              {clampedProgress}%
            </span>
          </div>
          <div className="mt-2.5 h-[2px] w-full overflow-hidden rounded-full bg-line">
            <div
              data-trace-progress-bar
              className="h-full w-full origin-left rounded-full bg-accent will-change-transform"
              style={{ transform: `scaleX(${clampedProgress / 100})` }}
            />
          </div>
        </div>
      </div>

      {/* Hairline gradient divider */}
      <div
        aria-hidden
        className="my-6 h-px w-full bg-gradient-to-r from-transparent via-line-strong/80 to-transparent"
      />

      {/* Desktop Horizontal Stepper (md+) */}
      <DocumentTraceDesktopPipeline
        steps={trace.steps}
        selectedStepKey={selectedStep?.key}
        onSelectStep={setSelectedKey}
      />

      {/* Mobile Vertical Timeline (<md) */}
      <DocumentTraceMobileTimeline
        steps={trace.steps}
        selectedStepKey={selectedStep?.key}
        onSelectStep={setSelectedKey}
      />

      {/* Interactive Detail / Explainer Panel */}
      {selectedStep ? (
        <DocumentTraceExplainerStrip
          step={selectedStep}
          activeReminder={activeReminder}
          explainerRef={explainerRef}
          onReminded={handleReminded}
          variant={variant}
        />
      ) : null}
    </section>
  );

  if (!trace.sla) {
    return traceCard;
  }

  return (
    <div className={isSheet ? "space-y-5" : "space-y-4"}>
      <ErpSlaWidget
        sla={trace.sla}
        variant={isSheet ? "sheet" : "default"}
        hideApprovalLink={trace.flow_key === "approval_workflow"}
      />
      {traceCard}
    </div>
  );
}
