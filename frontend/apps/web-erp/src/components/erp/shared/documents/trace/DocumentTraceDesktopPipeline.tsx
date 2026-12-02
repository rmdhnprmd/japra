"use client";

import type { DocumentTraceStepDto } from "@japra/api-contract";
import { AlertTriangle, ArrowRight, X } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import {
  isConnectorFlowing,
  isConnectorLit,
  resolveStepIcon,
  STATUS_STYLE,
} from "./documentTraceConfig";

interface DocumentTraceDesktopPipelineProps {
  steps: DocumentTraceStepDto[];
  selectedStepKey?: string;
  onSelectStep: (key: string) => void;
}

export function DocumentTraceDesktopPipeline({
  steps,
  selectedStepKey,
  onSelectStep,
}: DocumentTraceDesktopPipelineProps) {
  return (
    <div className="mt-6 hidden md:block">
      <div
        className="grid items-start gap-0"
        style={{
          gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))`,
        }}
      >
        {steps.map((step, index) => {
          const style = STATUS_STYLE[step.status];
          const Icon = resolveStepIcon(step.icon_key);
          const isSelected = selectedStepKey === step.key;
          const nextStep = steps[index + 1];
          const connectorLit = nextStep ? isConnectorLit(step.status, nextStep.status) : false;
          const connectorFlowing = nextStep
            ? isConnectorFlowing(step.status, nextStep.status)
            : false;
          const nextStyle = nextStep ? STATUS_STYLE[nextStep.status] : style;

          return (
            <div key={step.key} className="relative flex flex-col items-center px-2 text-center">
              {/* Connector to next node */}
              {nextStep ? (
                <div
                  aria-hidden
                  className="pointer-events-none absolute top-5 left-[calc(50%+24px)] right-[calc(-50%+24px)] h-4"
                >
                  <svg
                    viewBox="0 0 100 16"
                    preserveAspectRatio="none"
                    className="h-4 w-full overflow-visible"
                  >
                    {/* Base muted rail */}
                    <line
                      x1="0"
                      y1="8"
                      x2="100"
                      y2="8"
                      strokeWidth="2"
                      strokeDasharray={connectorLit ? undefined : "4 4"}
                      className="stroke-line-strong/80"
                    />
                    {/* Animated foreground progress path */}
                    {connectorLit ? (
                      <path
                        data-trace-connector
                        d="M 0 8 L 100 8"
                        fill="none"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        className={
                          nextStep.status === "completed"
                            ? "stroke-emerald-500"
                            : nextStyle.connectorStroke
                        }
                      />
                    ) : null}
                    {/* Lightweight GPU-friendly flowing dot on active transition */}
                    {connectorFlowing ? (
                      <circle
                        data-trace-flow-dot
                        data-travel="96"
                        data-axis="x"
                        cx="2"
                        cy="8"
                        r="3"
                        className="fill-accent"
                      />
                    ) : null}
                  </svg>
                </div>
              ) : null}

              {/* Clickable Stage Node */}
              <button
                type="button"
                data-trace-node
                onClick={() => onSelectStep(step.key)}
                onMouseEnter={() => onSelectStep(step.key)}
                aria-pressed={isSelected}
                className={cn(
                  "group relative z-10 flex flex-col items-center rounded-xl px-2 py-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                  isSelected ? "bg-bg/70" : "hover:bg-bg/40",
                )}
              >
                <div className="relative flex size-10 items-center justify-center">
                  {step.status === "active" || step.status === "partial" ? (
                    <span
                      data-trace-pulse-ring
                      aria-hidden
                      className={cn(
                        "pointer-events-none absolute inset-0 rounded-full border-2",
                        style.ringColor,
                      )}
                    />
                  ) : null}
                  <span
                    className={cn(
                      "relative flex size-10 items-center justify-center rounded-full border-2 transition-transform duration-150 group-hover:scale-105",
                      style.nodeBg,
                      style.nodeBorder,
                      style.nodeText,
                      isSelected && "ring-2 ring-accent/30 ring-offset-2 ring-offset-surface",
                    )}
                  >
                    {step.status === "completed" ? (
                      <svg viewBox="0 0 24 24" className="size-4.5" fill="none" aria-hidden>
                        <path
                          data-trace-check
                          d="M5 13l4 4L19 7"
                          stroke="currentColor"
                          strokeWidth="2.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    ) : step.status === "warning" ? (
                      <AlertTriangle className="size-4" aria-hidden />
                    ) : step.status === "cancelled" ? (
                      <X className="size-4" aria-hidden />
                    ) : (
                      <Icon className="size-4" aria-hidden />
                    )}
                  </span>
                </div>

                <span className="mt-2 text-xs font-semibold text-ink">{step.label}</span>

                <div className="mt-1 flex flex-wrap items-center justify-center gap-1">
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
                    <span className="rounded-full bg-accent px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-white">
                      Viewing
                    </span>
                  ) : null}
                </div>
              </button>

              {/* Linked Documents Pills */}
              {step.documents.length > 0 ? (
                <div className="mt-2 flex flex-wrap items-center justify-center gap-1">
                  {step.documents.map((doc) =>
                    doc.is_current ? (
                      <span
                        key={doc.id}
                        className="inline-flex items-center gap-1 rounded-md border border-accent/40 bg-accent/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-accent"
                      >
                        {doc.number}
                      </span>
                    ) : (
                      <Link
                        key={doc.id}
                        href={doc.href}
                        className="inline-flex items-center gap-1 rounded-md border border-line bg-bg/80 px-2 py-0.5 font-mono text-[10px] font-medium text-ink transition-colors hover:border-accent/50 hover:text-accent"
                      >
                        <span>{doc.number}</span>
                        {doc.status === "REVERSED" ? (
                          <span className="text-[9px] text-amber-600 dark:text-amber-400">
                            (Rev)
                          </span>
                        ) : null}
                      </Link>
                    ),
                  )}
                </div>
              ) : step.next_action ? (
                <div className="mt-2">
                  <Link
                    href={step.next_action.href}
                    className="inline-flex items-center gap-1 rounded-md border border-dashed border-accent/50 bg-accent/5 px-2 py-0.5 text-[10px] font-medium text-accent transition-colors hover:bg-accent/15"
                  >
                    <span>{step.next_action.label}</span>
                    <ArrowRight className="size-2.5" aria-hidden />
                  </Link>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
