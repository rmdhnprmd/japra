"use client";

import type { DocumentTraceStepDto } from "@japra/api-contract";
import { AlertTriangle, Check, X } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import {
  formatStepIndex,
  isConnectorLit,
  resolveStepIcon,
  STATUS_STYLE,
} from "./documentTraceConfig";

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
    <div className="space-y-3 md:hidden">
      {steps.map((step, index) => {
        const style = STATUS_STYLE[step.status];
        const Icon = resolveStepIcon(step.icon_key);
        const isSelected = selectedStepKey === step.key;
        const nextStep = steps[index + 1];
        const connectorLit = nextStep ? isConnectorLit(step.status, nextStep.status) : false;

        return (
          <div key={step.key} className="relative flex gap-3.5">
            {/* Vertical rail */}
            <div className="relative flex flex-col items-center pt-1">
              <button
                type="button"
                data-trace-node
                onClick={() => onSelectStep(step.key)}
                aria-pressed={isSelected}
                className={cn(
                  "relative z-10 flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full transition-transform",
                  style.nodeClass,
                  style.haloClass,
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
                <div className="my-1.5 w-0.5 flex-1">
                  <div
                    className={cn(
                      "h-full w-full rounded-full",
                      connectorLit
                        ? "bg-accent/70"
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
                "flex-1 cursor-pointer rounded-2xl border p-3.5 transition-colors",
                isSelected
                  ? "border-accent/25 bg-accent/[0.045]"
                  : "border-line bg-bg/40 hover:bg-surface-2/60",
              )}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={cn(
                      "font-mono text-[10px] tracking-[0.16em]",
                      isSelected ? "text-accent" : style.indexText,
                    )}
                  >
                    {formatStepIndex(index)}
                  </span>
                  <span className={cn("text-sm font-semibold", isSelected ? "text-ink" : style.titleText)}>
                    {step.label}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  {step.is_current_stage ? (
                    <span className="rounded-full bg-accent px-2 py-[2px] font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-[var(--accent-ink)]">
                      Viewing
                    </span>
                  ) : null}
                </div>
              </div>

              <p className={cn("mt-0.5 text-xs", style.statusText)}>{step.status_label}</p>

              {step.documents.length > 0 ? (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {step.documents.map((doc) =>
                    doc.is_current || !doc.href ? (
                      <span
                        key={doc.id}
                        className={cn(
                          "rounded-lg border px-2 py-0.5 font-mono text-[10.5px]",
                          doc.is_current
                            ? "border-accent/35 bg-accent/10 font-medium text-accent"
                            : "border-line bg-surface-2 text-muted",
                        )}
                      >
                        {doc.number}
                      </span>
                    ) : (
                      <Link
                        key={doc.id}
                        href={doc.href}
                        onClick={(e) => e.stopPropagation()}
                        className="rounded-lg border border-line bg-surface-2 px-2 py-0.5 font-mono text-[10.5px] text-muted transition-colors hover:border-accent/40 hover:text-accent"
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
