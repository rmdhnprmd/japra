"use client";

import type { ApprovalItemDto } from "@japra/api-contract";
import { X } from "lucide-react";
import { useTransition } from "react";
import { ErpDrawer } from "@/components/erp/shared/ErpOverlay";
import { ApprovalAuditTimeline } from "./ApprovalAuditTimeline";
import { ApprovalDecisionForm } from "./ApprovalDecisionForm";
import { ApprovalResubmitCard } from "./ApprovalResubmitCard";
import { ApprovalSubjectDetailsCard } from "./ApprovalSubjectDetailsCard";
import { ApprovalSummaryCard } from "./ApprovalSummaryCard";

interface ApprovalDetailDrawerProps {
  open: boolean;
  item: ApprovalItemDto | null;
  isTa: boolean;
  onClose: () => void;
  onExited?: () => void;
  onBeforeAction: () => void;
  onError: (data: unknown, fallback: string) => void;
  onValidationError: (message: string) => void;
  onCompleted: (notice: string, devAuditorToken?: string | null) => Promise<void> | void;
}

export function ApprovalDetailDrawer({
  open,
  item,
  isTa,
  onClose,
  onExited,
  onBeforeAction,
  onError,
  onValidationError,
  onCompleted,
}: ApprovalDetailDrawerProps) {
  return (
    <ErpDrawer
      open={open && Boolean(item)}
      onClose={onClose}
      onExited={onExited}
      side="right"
      panelClassName="h-full w-full max-w-lg"
      ariaLabel={
        item ? `Approval details for ${item.subject_reference ?? item.id.slice(0, 8)}` : "Approval details"
      }
    >
      {item ? (
        <ApprovalDetailDrawerContent
          key={`${item.id}-${item.version}`}
          item={item}
          isTa={isTa}
          onClose={onClose}
          onBeforeAction={onBeforeAction}
          onError={onError}
          onValidationError={onValidationError}
          onCompleted={onCompleted}
        />
      ) : null}
    </ErpDrawer>
  );
}

function ApprovalDetailDrawerContent({
  item,
  isTa,
  onClose,
  onBeforeAction,
  onError,
  onValidationError,
  onCompleted,
}: Omit<ApprovalDetailDrawerProps, "open" | "onExited" | "item"> & { item: ApprovalItemDto }) {
  const [isPending, startTransition] = useTransition();

  return (
    <div className="flex h-full w-full flex-col overflow-y-auto border-l border-line bg-surface p-6 shadow-2xl">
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
          className="rounded-lg p-1.5 text-muted transition-colors hover:bg-surface-2 hover:text-ink"
          aria-label="Close panel"
        >
          <X className="size-4" />
        </button>
      </div>

      <div className="mt-4 space-y-4 text-xs">
        <ApprovalSummaryCard item={item} />

        <ApprovalSubjectDetailsCard details={item.subject_details} />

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
  );
}
