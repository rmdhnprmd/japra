"use client";

import type { DocumentTraceStepDto } from "@japra/api-contract";
import { AlertTriangle, Check, X } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { isConnectorLit, resolveStepIcon, STATUS_STYLE } from "./documentTraceConfig";

interface DocumentTraceMobileTimelineProps {
  steps: DocumentTraceStepDto[];
  selectedStepKey?: string;
  onSelectStep: (key: string) => void;
}

export function DocumentTraceMobileTimeline({
  steps,
  selectedStepKey,
  onSelectStep,
}: DocumentTraceMobileTimelineProps) {
  return (
    <div className="mt-5 space-y-3 md:hidden">
      {steps.map((step, index) => {
        const style = STATUS_STYLE[step.status];
        const Icon = resolveStepIcon(step.icon_key);
        const isSelected = selectedStepKey === step.key;
        const nextStep = steps[index + 1];
        const connectorLit = nextStep ? isConnectorLit(step.status, nextStep.status) : false;

        return (
          <div key={step.key} className="relative flex gap-3">
            {/* Vertical rail */}
            <div className="relative flex flex-col items-center">
              <button
                type="button"
                data-trace-node
                onClick={() => onSelectStep(step.key)}
                aria-pressed={isSelected}
                className={cn(
                  "relative z-10 flex size-9 shrink-0 items-center justify-center rounded-full border-2",
                  style.nodeBg,
                  style.nodeBorder,
                  style.nodeText,
                  isSelected && "ring-2 ring-accent/30 ring-offset-2 ring-offset-surface",
                )}
              >
                {step.status === "completed" ? (
                  <Check className="size-4" aria-hidden />
                ) : step.status === "warning" ? (
                  <AlertTriangle className="size-4" aria-hidden />
                ) : step.status === "cancelled" ? (
                  <X className="size-4" aria-hidden />
                ) : (
                  <Icon className="size-4" aria-hidden />
                )}
              </button>
              {nextStep ? (
                <div className="my-1 w-0.5 flex-1">
                  <div
                    className={cn(
                      "h-full w-full rounded-full",
                      connectorLit
                        ? "bg-emerald-500/70"
                        : "border-l border-dashed border-line-strong",
                    )}
                  />
                </div>
              ) : null}
            </div>

            {/* Mobile stage body */}
            <div
              onClick={() => onSelectStep(step.key)}
              className={cn(
                "flex-1 cursor-pointer rounded-xl border p-3 transition-colors",
                isSelected ? "border-accent/40 bg-bg/70" : "border-line/70 bg-bg/30",
              )}
            >
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span className="text-xs font-semibold text-ink">{step.label}</span>
                <div className="flex items-center gap-1">
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-[10px] font-medium",
                      style.badgeBg,
                      style.badgeText,
                    )}
                  >
                    {step.status_label}
                  </span>
                  {step.is_current_stage ? (
                    <span className="rounded-full bg-accent px-1.5 py-0.5 text-[9px] font-semibold uppercase text-white">
                      Viewing
                    </span>
                  ) : null}
                </div>
              </div>
              {step.metric_text ? (
                <p className="mt-1 font-mono text-[11px] text-muted">{step.metric_text}</p>
              ) : null}
              {step.documents.length > 0 ? (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {step.documents.map((doc) =>
                    doc.is_current ? (
                      <span
                        key={doc.id}
                        className="rounded-md border border-accent/40 bg-accent/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-accent"
                      >
                        {doc.number}
                      </span>
                    ) : (
                      <Link
                        key={doc.id}
                        href={doc.href}
                        className="rounded-md border border-line bg-surface px-2 py-0.5 font-mono text-[10px] font-medium text-ink hover:border-accent/50 hover:text-accent"
                      >
                        {doc.number}
                      </Link>
                    ),
                  )}
                </div>
              ) : null}
            </div>
          </div>
        );
      })}
    </div>
  );
}
