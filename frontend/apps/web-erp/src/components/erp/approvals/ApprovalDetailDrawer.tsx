"use client";

import type { ApprovalItemDto } from "@japra/api-contract";
import { X } from "lucide-react";
import { useTransition } from "react";
import { ApprovalAuditTimeline } from "./ApprovalAuditTimeline";
import { ApprovalDecisionForm } from "./ApprovalDecisionForm";
import { ApprovalResubmitCard } from "./ApprovalResubmitCard";
import { ApprovalSummaryCard } from "./ApprovalSummaryCard";

interface ApprovalDetailDrawerProps {
  item: ApprovalItemDto;
  isTa: boolean;
  onClose: () => void;
  onBeforeAction: () => void;
  onError: (data: unknown, fallback: string) => void;
  onValidationError: (message: string) => void;
  onCompleted: (notice: string, devAuditorToken?: string | null) => Promise<void> | void;
}

export function ApprovalDetailDrawer({
  item,
  isTa,
  onClose,
  onBeforeAction,
  onError,
  onValidationError,
  onCompleted,
}: ApprovalDetailDrawerProps) {
  const [isPending, startTransition] = useTransition();

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[var(--overlay-backdrop)]">
      <div className="flex h-full w-full max-w-lg flex-col overflow-y-auto border-l border-line bg-surface p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-line pb-4">
          <div>
            <p className="font-mono text-[10.5px] uppercase tracking-wider text-accent">
              {item.subject_type} · Tier {item.tier_level} · v{item.version}
            </p>
            <h2 className="mt-1 font-display text-lg font-semibold text-ink">
              {item.subject_reference ?? item.id.slice(0, 8)}
            </h2>
            <p className="mt-0.5 text-xs text-muted">{item.subject_summary}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-muted hover:bg-surface-2 hover:text-ink"
            aria-label="Tutup panel"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="mt-4 space-y-4 text-xs">
          <ApprovalSummaryCard item={item} />

          {item.status === "PENDING" || item.status === "ESCALATED" ? (
            <ApprovalDecisionForm
              item={item}
              isTa={isTa}
              isPending={isPending}
              startTransition={startTransition}
              onBeforeAction={onBeforeAction}
              onError={onError}
              onValidationError={onValidationError}
              onCompleted={onCompleted}
            />
          ) : null}

          {item.can_resubmit ? (
            <ApprovalResubmitCard
              item={item}
              isPending={isPending}
              startTransition={startTransition}
              onBeforeAction={onBeforeAction}
              onError={onError}
              onCompleted={onCompleted}
            />
          ) : null}

          <ApprovalAuditTimeline timeline={item.timeline} />
        </div>
      </div>
    </div>
  );
}
