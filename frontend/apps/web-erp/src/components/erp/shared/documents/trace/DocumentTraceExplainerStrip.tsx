"use client";

import type { DocumentTraceReminderDto, DocumentTraceStepDto } from "@japra/api-contract";
import { ArrowRight, Clock, User } from "lucide-react";
import type { RefObject } from "react";
import { ErpLinkButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { formatDateTimeId } from "@/lib/workspace/formatters";
import { DocumentReminderAction } from "../DocumentReminderAction";
import { DocumentResponsibilityBadge } from "../DocumentResponsibilityBadge";

interface DocumentTraceExplainerStripProps {
  step: DocumentTraceStepDto;
  activeReminder: DocumentTraceReminderDto | null;
  explainerRef: RefObject<HTMLDivElement | null>;
  onReminded: (updated: DocumentTraceReminderDto) => void;
}

export function DocumentTraceExplainerStrip({
  step,
  activeReminder,
  explainerRef,
  onReminded,
}: DocumentTraceExplainerStripProps) {
  return (
    <div
      ref={explainerRef}
      className="mt-5 flex flex-wrap items-start justify-between gap-3 rounded-xl border border-line/80 bg-bg/60 px-4 py-3"
    >
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-ink">{step.label}</span>
          {step.metric_text ? (
            <span className="font-mono text-[11px] text-accent">{step.metric_text}</span>
          ) : null}
        </div>
        <p className="text-xs leading-relaxed text-muted">{step.explainer_text}</p>
        {step.next_responsibility ? (
          <div className="pt-0.5">
            <DocumentResponsibilityBadge responsibility={step.next_responsibility} />
          </div>
        ) : null}
        {step.actor_name || step.timestamp ? (
          <div className="flex flex-wrap items-center gap-3 pt-0.5 text-[11px] text-muted">
            {step.actor_name ? (
              <span className="inline-flex items-center gap-1">
                <User className="size-3" aria-hidden />
                {step.actor_name}
              </span>
            ) : null}
            {step.timestamp ? (
              <span className="inline-flex items-center gap-1 font-mono">
                <Clock className="size-3" aria-hidden />
                {formatDateTimeId(step.timestamp)}
              </span>
            ) : null}
          </div>
        ) : null}
      </div>

      {step.next_action || activeReminder ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-col sm:items-end">
          {step.next_action ? (
            <ErpLinkButton
              href={step.next_action.href}
              variant="secondary"
              size="sm"
              rounded="lg"
              className="shrink-0 gap-1.5"
            >
              <span>{step.next_action.label}</span>
              <ArrowRight className="size-3.5" aria-hidden />
            </ErpLinkButton>
          ) : null}
          {activeReminder ? (
            <DocumentReminderAction reminder={activeReminder} onReminded={onReminded} />
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
