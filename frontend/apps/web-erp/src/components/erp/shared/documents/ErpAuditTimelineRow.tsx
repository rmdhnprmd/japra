"use client";

import { ShieldCheck, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatDateTimeId } from "@/lib/workspace/formatters";
import type { TimelineNodeTone, UnifiedTimelineNode } from "./erpAuditCardHelpers";

const NODE_CIRCLE_CLASSES: Record<TimelineNodeTone, string> = {
  mint: "bg-emerald-500 text-white shadow-sm shadow-emerald-500/20",
  danger: "bg-rose-500 text-white shadow-sm shadow-rose-500/20",
  warning: "bg-amber-500 text-white shadow-sm shadow-amber-500/20",
  sky: "bg-sky-500 text-white shadow-sm shadow-sky-500/20",
  lavender: "bg-violet-500 text-white shadow-sm shadow-violet-500/20",
  neutral: "bg-surface-2 text-ink border border-line",
};

const PILL_CLASSES: Record<NonNullable<UnifiedTimelineNode["pillTone"]>, string> = {
  lavender: "bg-tint-lavender text-[var(--tint-ink-lavender)]",
  danger: "bg-danger-soft text-danger-ink",
  warning: "bg-warning/15 text-warning-ink",
  mint: "bg-tint-mint text-[var(--tint-ink-mint)]",
  neutral: "bg-surface-2 text-muted",
};

function getInitials(name: string): string {
  const cleaned = name.trim();
  if (!cleaned) return "?";
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}

export function ErpAuditTimelineRow({
  node,
  isLast,
}: {
  node: UnifiedTimelineNode;
  isLast: boolean;
}) {
  const Icon = node.icon;

  return (
    <li className={cn("relative flex gap-3", !isLast && "pb-5")}>
      <div className="flex w-7 shrink-0 flex-col items-center">
        <span
          className={cn(
            "flex size-7 shrink-0 items-center justify-center rounded-full",
            NODE_CIRCLE_CLASSES[node.tone],
          )}
          aria-hidden
        >
          <Icon className="size-3.5" strokeWidth={2.4} />
        </span>
        {!isLast ? <span className="mt-1.5 w-px flex-1 bg-line" aria-hidden /> : null}
      </div>

      <div className="min-w-0 flex-1 pt-0.5">
        {node.timestamp || node.pillLabel ? (
          <div className="flex flex-wrap items-center gap-2">
            {node.timestamp ? (
              <time
                dateTime={node.timestamp}
                className="font-mono text-[11px] tabular-nums text-muted"
              >
                {formatDateTimeId(node.timestamp)}
              </time>
            ) : null}
            {node.pillLabel ? (
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold leading-tight",
                  PILL_CLASSES[node.pillTone ?? "neutral"],
                )}
              >
                {node.isSystemActor ? (
                  <Sparkles className="size-2.5 shrink-0" aria-hidden />
                ) : null}
                <span>{node.pillLabel}</span>
              </span>
            ) : null}
          </div>
        ) : null}

        <p className="mt-0.5 text-[13px] font-semibold leading-snug text-ink">
          {node.title}
        </p>

        {node.actor ? (
          <div className="mt-1.5 flex items-center gap-1.5 text-xs text-muted">
            <span
              className={cn(
                "flex size-5 shrink-0 items-center justify-center rounded-full text-[9px] font-semibold",
                node.isSystemActor
                  ? "bg-tint-lavender text-[var(--tint-ink-lavender)]"
                  : "border border-line bg-surface-2 text-ink/80",
              )}
              aria-hidden
            >
              {node.isSystemActor ? (
                <ShieldCheck className="size-2.5" />
              ) : (
                getInitials(node.actor)
              )}
            </span>
            <span className="truncate">{node.actor}</span>
          </div>
        ) : null}

        {node.note ? (
          <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-muted">
            {node.note}
          </p>
        ) : null}
      </div>
    </li>
  );
}
