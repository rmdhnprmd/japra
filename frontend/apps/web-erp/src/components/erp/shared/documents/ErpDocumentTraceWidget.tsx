"use client";

import type {
  DocumentTraceDto,
  DocumentTraceReminderDto,
  DocumentTraceStepDto,
} from "@japra/api-contract";
import { RotateCcw, Route } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { cn } from "@/lib/utils";
import { DocumentTraceDesktopPipeline } from "./trace/DocumentTraceDesktopPipeline";
import { DocumentTraceExplainerStrip } from "./trace/DocumentTraceExplainerStrip";
import { DocumentTraceMobileTimeline } from "./trace/DocumentTraceMobileTimeline";
import { getReminderCacheKey } from "./trace/documentTraceConfig";
import { useDocumentTraceMotion } from "./trace/useDocumentTraceMotion";

interface ErpDocumentTraceWidgetProps {
  trace: DocumentTraceDto;
  title?: string;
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
  className,
}: ErpDocumentTraceWidgetProps) {
  const [selection, setSelection] = useState<{ docId: string; key: string } | null>(null);
  const [replayNonce, setReplayNonce] = useState(0);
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

  const completedCount = useMemo(
    () => trace.steps.filter((s) => s.status === "completed").length,
    [trace.steps],
  );

  const selectedStep: DocumentTraceStepDto | undefined = useMemo(
    () => trace.steps.find((s) => s.key === selectedKey) ?? trace.steps[0],
    [selectedKey, trace.steps],
  );

  const { containerRef, explainerRef } = useDocumentTraceMotion({
    trace,
    replayNonce,
    selectedKey,
  });

  const handleReplay = () => {
    setReplayNonce((n) => n + 1);
  };

  const activeReminder = useMemo(() => {
    const baseReminder = selectedStep?.reminder ?? null;
    if (!baseReminder) return null;
    const cacheKey = getReminderCacheKey(baseReminder);
    return reminderOverrides[cacheKey] ?? baseReminder;
  }, [reminderOverrides, selectedStep]);

  return (
    <section
      ref={containerRef}
      aria-label={title}
      className={cn(
        "relative overflow-hidden rounded-2xl border border-line bg-surface p-5",
        className,
      )}
    >
      {/* Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex size-7 items-center justify-center rounded-lg bg-accent/12 text-accent">
            <Route className="size-3.5" aria-hidden />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-semibold text-ink">{title}</h2>
              <span className="rounded-full border border-line bg-bg/80 px-2 py-0.5 font-mono text-[10px] font-medium text-ink">
                {completedCount}/{trace.steps.length} Stages · {trace.progress_percent}%
              </span>
              {trace.flow_variant === "standalone" ? (
                <span className="rounded-full bg-amber-500/12 px-2 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300">
                  Direct Flow
                </span>
              ) : null}
            </div>
            <p className="mt-0.5 text-[11px] text-muted">{trace.summary_text}</p>
          </div>
        </div>

        <ErpButton
          type="button"
          variant="ghost"
          size="sm"
          rounded="lg"
          onClick={handleReplay}
          title="Replay trace animation"
          className="gap-1.5 text-[11px] text-muted hover:text-ink"
        >
          <RotateCcw className="size-3.5" aria-hidden />
          <span>Replay</span>
        </ErpButton>
      </div>

      {/* Slim GPU-scaled progress rail */}
      <div className="mt-4 h-1 w-full overflow-hidden rounded-full bg-bg">
        <div
          data-trace-progress-bar
          className="h-full w-full origin-left rounded-full bg-accent will-change-transform"
          style={{ transform: `scaleX(${Math.max(0, Math.min(1, trace.progress_percent / 100))})` }}
        />
      </div>

      {/* Desktop Horizontal Pipeline (md+) */}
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

      {/* Interactive Explainer Strip */}
      {selectedStep ? (
        <DocumentTraceExplainerStrip
          step={selectedStep}
          activeReminder={activeReminder}
          explainerRef={explainerRef}
          onReminded={handleReminded}
        />
      ) : null}
    </section>
  );
}
