"use client";

import type { StructuredBlockPayload } from "@japra/api-contract";
import { AlertTriangle, Info, RefreshCw, ShieldAlert } from "lucide-react";
import {
  ErpBanner,
  type ErpBannerTone,
  type ErpBannerVariant,
} from "@/components/erp/shared/ui/ErpBanner";
import {
  ErpStatusBadge,
  type ErpStatusBadgeTone,
} from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatEnumLabel } from "@/lib/workspace/formatters";

interface StructuredBlockBannerProps {
  payload: StructuredBlockPayload;
  onDismiss?: () => void;
  variant?: ErpBannerVariant;
}

const CATEGORY_MAP: Record<
  string,
  {
    tone: ErpBannerTone;
    badgeTone: ErpStatusBadgeTone;
    Icon: typeof ShieldAlert;
  }
> = {
  BLOCK: { tone: "danger", badgeTone: "danger", Icon: ShieldAlert },
  ESCALATE: { tone: "warning", badgeTone: "peach", Icon: AlertTriangle },
  CONTEXT: { tone: "accent", badgeTone: "lavender", Icon: RefreshCw },
};

export function StructuredBlockBanner({
  payload,
  onDismiss,
  variant = "inline",
}: StructuredBlockBannerProps) {
  const { tone, badgeTone, Icon } = CATEGORY_MAP[payload.response_category] ?? {
    tone: "info" as const,
    badgeTone: "sky" as const,
    Icon: Info,
  };

  return (
    <ErpBanner
      tone={tone}
      variant={variant}
      role="alert"
      icon={<Icon className="size-3.5" aria-hidden />}
      title={payload.user_message}
      onDismiss={onDismiss}
      dismissLabel="Dismiss governance alert"
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <ErpStatusBadge
          tone={badgeTone}
          shape="rounded"
          mono={false}
          className="px-1.5 py-0 text-[10px] font-semibold"
        >
          {formatEnumLabel(payload.response_category)}
        </ErpStatusBadge>
        <span className="font-mono text-[11px] text-muted">
          {formatEnumLabel(payload.rule_code)}
        </span>
        {payload.next_step_actor !== "NONE" ? (
          <>
            <span aria-hidden className="text-line-strong">
              ·
            </span>
            <span className="text-[11px] text-muted">
              Next:{" "}
              <span className="font-medium text-ink/85">
                {formatEnumLabel(payload.next_step_actor)}
              </span>
            </span>
          </>
        ) : null}
      </div>
    </ErpBanner>
  );
}
