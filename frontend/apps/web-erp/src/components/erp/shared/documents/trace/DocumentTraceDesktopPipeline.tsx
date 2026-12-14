"use client";

import type { DocumentTraceStepDto } from "@japra/api-contract";
import { AlertTriangle, ArrowRight, X } from "lucide-react";
import Link from "next/link";
import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";
import {
  formatStepIndex,
  isConnectorLit,
  isConnectorMomentum,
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
    <div className="hidden md:block">
      <div
        className="grid items-stretch gap-1"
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
          const connectorMomentum = nextStep
            ? !connectorLit && isConnectorMomentum(step.status, nextStep.status)
            : false;
          const nextStyle = nextStep ? STATUS_STYLE[nextStep.status] : style;
          const sheenIndex = connectorLit
            ? steps
                .slice(0, index)
                .filter((s, i) => isConnectorLit(s.status, steps[i + 1].status)).length
            : 0;

          return (
            <div key={step.key} className="relative flex flex-col">
              {/* Connector to next stage node: centered on the 52px node (12px card padding + 26px),
                  40px clearance from each node center (grid gap-1 = 4px is subtracted on the right). */}
              {nextStep ? (
                <div
                  aria-hidden
                  className="pointer-events-none absolute top-[30px] left-[calc(50%+40px)] right-[calc(-50%+36px)] z-10 h-4 overflow-hidden"
                >
                  {/* Upcoming rail: 1px, 3px dash / 6px gap, border-strong. Extends 9px left so the
                      ambient march (x: 0 → 9px, one dash period) loops seamlessly. */}
                  {!connectorLit ? (
                    <span
                      data-trace-dash
                      className="absolute top-[7.5px] -left-[9px] right-0 h-px bg-[repeating-linear-gradient(90deg,var(--border-strong)_0_3px,transparent_3px_9px)]"
                    />
                  ) : null}

                  {/* Completed rail: solid 1.5px deep accent, drawn left → right via scaleX */}
                  {connectorLit ? (
                    <span
                      data-trace-connector
                      className={cn(
                        "absolute inset-x-0 top-[7.25px] h-[1.5px] origin-left rounded-full",
                        nextStyle.connectorBg,
                      )}
                    />
                  ) : null}

                  {/* Completed rail sheen: soft highlight gliding along the solid rail (CSS loop) */}
                  {connectorLit ? (
                    <span
                      data-trace-sheen-track
                      className="absolute inset-x-0 top-[7.25px] h-[1.5px]"
                      style={{ "--trace-delay": `${0.9 + sheenIndex * 0.35}s` } as CSSProperties}
                    >
                      <span
                        data-trace-sheen
                        className="absolute top-0 -left-14 h-full w-14 rounded-full bg-[linear-gradient(90deg,transparent,rgba(255,255,255,0.9),transparent)] opacity-0"
                      />
                    </span>
                  ) : null}

                  {/* Momentum: 110px accent fade leaving the current stage */}
                  {connectorMomentum ? (
                    <span
                      data-trace-connector
                      className="absolute top-[7.25px] left-0 h-[1.5px] w-[min(110px,70%)] origin-left rounded-full bg-[linear-gradient(90deg,color-mix(in_srgb,var(--accent)_67%,transparent),transparent)]"
                    />
                  ) : null}

                  {/* Momentum comet: accent streak travelling toward the next stage (CSS loop) */}
                  {connectorMomentum ? (
                    <span
                      data-trace-comet-track
                      className="absolute inset-x-0 top-[7.25px] h-[1.5px]"
                    >
                      <span
                        data-trace-comet
                        className="absolute top-0 -left-16 h-full w-16 rounded-full bg-[linear-gradient(90deg,transparent,var(--accent))] opacity-0"
                      />
                    </span>
                  ) : null}
                </div>
              ) : null}

              {/* Stage Card */}
              <div
                onMouseEnter={() => onSelectStep(step.key)}
                className={cn(
                  "relative flex flex-1 flex-col items-center rounded-2xl border px-3 pt-3 pb-5 text-center transition-all duration-200",
                  isSelected
                    ? "border-accent/25 bg-accent/[0.045]"
                    : "border-transparent hover:bg-surface-2/50",
                )}
              >
                {/* VIEWING badge on current document's stage */}
                {step.is_current_stage ? (
                  <span className="pointer-events-none absolute top-2 right-2 z-30 rounded-full bg-accent px-2 py-[3px] font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-[var(--accent-ink)] ring-2 ring-surface lg:top-3 lg:right-3">
                    Viewing
                  </span>
                ) : null}

                {/* Clickable Node + Stage Text */}
                <button
                  type="button"
                  data-trace-node
                  onClick={() => onSelectStep(step.key)}
                  aria-pressed={isSelected}
                  className="group relative z-20 flex w-full cursor-pointer flex-col items-center rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <div className="relative flex size-[52px] items-center justify-center">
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
                        "relative flex size-[52px] items-center justify-center rounded-full transition-transform duration-200 group-hover:scale-[1.04]",
                        style.nodeClass,
                        style.haloClass,
                      )}
                    >
                      {step.status === "completed" ? (
                        <svg viewBox="0 0 24 24" className="size-5" fill="none" aria-hidden>
                          <path
                            data-trace-check
                            d="M5 13l4 4L19 7"
                            stroke="currentColor"
                            strokeWidth="2.25"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      ) : step.status === "warning" ? (
                        <AlertTriangle className="size-5" aria-hidden />
                      ) : step.status === "cancelled" ? (
                        <X className="size-5" aria-hidden />
                      ) : (
                        <Icon className="size-5" aria-hidden />
                      )}
                    </span>
                  </div>

                  {/* Step Index + Stage Name + Status */}
                  <div className="mt-4 flex flex-col items-center gap-1">
                    <span
                      className={cn(
                        "font-mono text-[10px] tracking-[0.18em]",
                        isSelected ? "text-accent" : style.indexText,
                      )}
                    >
                      {formatStepIndex(index)}
                    </span>
                    <span
                      className={cn(
                        "text-[15px] font-semibold leading-snug tracking-tight lg:text-[16px]",
                        isSelected ? "text-ink" : style.titleText,
                      )}
                    >
                      {step.label}
                    </span>
                    <span className={cn("text-xs leading-snug", style.statusText)}>
                      {step.status_label}
                    </span>
                  </div>
                </button>

                {/* Linked Document Chips */}
                {step.documents.length > 0 ? (
                  <div className="relative z-10 mt-3.5 flex flex-wrap items-center justify-center gap-1.5">
                    {step.documents.map((doc) => {
                      const isAccentChip = doc.is_current || isSelected;
                      if (doc.is_current || !doc.href) {
                        return (
                          <span
                            key={doc.id}
                            className={cn(
                              "inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-mono text-[11px] tracking-[0.03em]",
                              doc.is_current
                                ? "border-accent/35 bg-accent/10 font-medium text-accent"
                                : "border-line bg-surface-2 text-muted",
                            )}
                          >
                            <span>{doc.number}</span>
                            {doc.status === "REVERSED" ? (
                              <span className="text-[9px] text-amber-600 dark:text-amber-400">
                                (Rev)
                              </span>
                            ) : null}
                          </span>
                        );
                      }
                      return (
                        <Link
                          key={doc.id}
                          href={doc.href}
                          className={cn(
                            "inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-mono text-[11px] tracking-[0.03em] transition-colors",
                            isAccentChip
                              ? "border-accent/35 bg-accent/10 text-accent hover:bg-accent/15"
                              : "border-line bg-surface-2 text-muted hover:border-accent/40 hover:text-accent",
                          )}
                        >
                          <span>{doc.number}</span>
                          {doc.status === "REVERSED" ? (
                            <span className="text-[9px] text-amber-600 dark:text-amber-400">
                              (Rev)
                            </span>
                          ) : null}
                        </Link>
                      );
                    })}
                  </div>
                ) : step.next_action?.href ? (
                  <div className="relative z-10 mt-3.5">
                    <Link
                      href={step.next_action.href}
                      className="inline-flex items-center gap-1 rounded-lg border border-dashed border-accent/45 bg-accent/[0.05] px-2.5 py-1 text-[11px] font-medium text-accent transition-colors hover:bg-accent/12"
                    >
                      <span>{step.next_action.label}</span>
                      <ArrowRight className="size-3" aria-hidden />
                    </Link>
                  </div>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
