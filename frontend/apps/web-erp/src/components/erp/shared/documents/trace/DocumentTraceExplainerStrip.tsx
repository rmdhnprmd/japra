"use client";

import type { DocumentTraceReminderDto, DocumentTraceStepDto } from "@japra/api-contract";
import type { RefObject } from "react";
import { cn } from "@/lib/utils";
import { DocumentResponsibilityBadge } from "../DocumentResponsibilityBadge";
import { parseTraceMetric, resolveSecondaryDocumentAction } from "./documentTraceConfig";
import {
  DocumentTraceActions,
  DocumentTraceMetricInline,
  DocumentTraceProvenance,
} from "./DocumentTraceExplainerParts";

interface DocumentTraceExplainerStripProps {
  step: DocumentTraceStepDto;
  activeReminder: DocumentTraceReminderDto | null;
  explainerRef: RefObject<HTMLDivElement | null>;
  onReminded: (updated: DocumentTraceReminderDto) => void;
  variant?: "card" | "sheet";
}

export function DocumentTraceExplainerStrip({
  step,
  activeReminder,
  explainerRef,
  onReminded,
  variant = "card",
}: DocumentTraceExplainerStripProps) {
  const parsedMetric = parseTraceMetric(step.metric_text);
  const secondaryAction = resolveSecondaryDocumentAction(step);
  const hasActions = Boolean(secondaryAction || step.next_action || activeReminder);
  const hasRightCluster = Boolean(parsedMetric || hasActions);
  const hasResponsibility = Boolean(step.next_responsibility);
  const hasProvenance = Boolean(step.actor_name || step.timestamp);
  const hasMetaRow = hasResponsibility || hasProvenance;
  const isSheet = variant === "sheet";

  return (
    <div
      ref={explainerRef}
      className={cn(
        "mt-5",
        isSheet
          ? "border-t border-line/80 pt-4"
          : "rounded-xl border border-line/80 bg-bg/45 px-5 py-4",
      )}
    >
      {/* Row 1: Stage statement + right-anchored metric & actions */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-5">
        <p className="min-w-0 text-[13.5px] font-medium leading-snug text-ink sm:text-sm">
          {step.explainer_text}
        </p>

        {hasRightCluster ? (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 sm:shrink-0 sm:justify-end">
            {parsedMetric ? <DocumentTraceMetricInline metric={parsedMetric} /> : null}

            {parsedMetric && hasActions ? (
              <span aria-hidden className="hidden h-4 w-px bg-line sm:block" />
            ) : null}

            {hasActions ? (
              <DocumentTraceActions
                secondaryAction={secondaryAction}
                nextAction={step.next_action}
                activeReminder={activeReminder}
                onReminded={onReminded}
              />
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Row 2: Responsibility indicator + provenance metadata */}
      {hasMetaRow ? (
        <div
          className={cn(
            "mt-2.5 flex flex-wrap items-center gap-x-5 gap-y-1.5",
            hasResponsibility && hasProvenance ? "justify-between" : "justify-start",
          )}
        >
          {step.next_responsibility ? (
            <DocumentResponsibilityBadge responsibility={step.next_responsibility} />
          ) : null}

          {hasProvenance ? (
            <DocumentTraceProvenance
              actorName={step.actor_name}
              actorAvatarDataUrl={step.actor_avatar_data_url}
              timestamp={step.timestamp}
            />
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
