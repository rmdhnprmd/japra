"use client";

import type { StructuredBlockPayload } from "@japra/api-contract";
import { AlertTriangle, Info, RefreshCw, ShieldAlert } from "lucide-react";
import { ErpCallout, type ErpCalloutTone } from "@/components/erp/shared/ErpCallout";
import { formatEnumLabel } from "@/lib/workspace/formatters";

interface StructuredBlockBannerProps {
  payload: StructuredBlockPayload;
  onDismiss?: () => void;
}

export function StructuredBlockBanner({ payload, onDismiss }: StructuredBlockBannerProps) {
  const tone: ErpCalloutTone =
    payload.response_category === "BLOCK"
      ? "danger"
      : payload.response_category === "ESCALATE"
        ? "warning"
        : payload.response_category === "CONTEXT"
          ? "lavender"
          : "success";

  const Icon =
    payload.response_category === "BLOCK"
      ? ShieldAlert
      : payload.response_category === "ESCALATE"
        ? AlertTriangle
        : payload.response_category === "CONTEXT"
          ? RefreshCw
          : Info;

  return (
    <ErpCallout tone={tone} role="alert" className="leading-relaxed">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold tracking-tight">
                {formatEnumLabel(payload.rule_code)}
              </span>
              <span className="rounded bg-[var(--banner-pill-bg)] px-1.5 py-0.5 text-[10px] font-medium">
                {formatEnumLabel(payload.response_category)}
              </span>
              {payload.next_step_actor !== "NONE" ? (
                <span className="text-[10px] opacity-85">
                  Next: {formatEnumLabel(payload.next_step_actor)}
                </span>
              ) : null}
            </div>
            <p className="text-[12.5px] font-medium">{payload.user_message}</p>
          </div>
        </div>
        {onDismiss ? (
          <button
            type="button"
            onClick={onDismiss}
            className="rounded px-2 py-1 text-[11px] font-medium opacity-75 transition hover:bg-[var(--banner-chip-bg)] hover:opacity-100"
          >
            Dismiss
          </button>
        ) : null}
      </div>
    </ErpCallout>
  );
}

