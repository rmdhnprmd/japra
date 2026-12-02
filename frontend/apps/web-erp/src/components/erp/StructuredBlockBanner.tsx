"use client";

import type { StructuredBlockPayload } from "@japra/api-contract";
import { AlertTriangle, Info, RefreshCw, ShieldAlert } from "lucide-react";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpCallout, type ErpCalloutTone } from "@/components/erp/shared/ui/ErpCallout";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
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
              <ErpStatusBadge
                tone="surface"
                shape="rounded"
                mono={false}
                className="bg-[var(--banner-pill-bg)] px-1.5 font-medium text-inherit"
              >
                {formatEnumLabel(payload.response_category)}
              </ErpStatusBadge>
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
          <ErpButton
            variant="ghost"
            size="xs"
            onClick={onDismiss}
            className="rounded px-2 py-1 text-current opacity-75 hover:bg-[var(--banner-chip-bg)] hover:text-current hover:opacity-100"
          >
            Dismiss
          </ErpButton>
        ) : null}
      </div>
    </ErpCallout>
  );
}

