"use client";

import type { ApprovalItemDto } from "@japra/api-contract";
import { useTransition } from "react";
import { ErpDrawerFrame } from "@/components/erp/shared/ErpDrawerFrame";
import { ErpDrawer } from "@/components/erp/shared/ErpOverlay";
import { formatEnumLabel } from "@/lib/workspace/formatters";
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
    <ErpDrawerFrame
      eyebrow={`${formatEnumLabel(item.subject_type)} · Tier ${item.tier_level} · v${item.version}`}
      eyebrowClassName="font-sans text-[10.5px] uppercase tracking-wider"
      title={item.subject_reference ?? item.id.slice(0, 8)}
      titleClassName="mt-1 text-lg"
      subtitle={item.subject_summary}
      onClose={onClose}
      closeLabel="Close panel"
      bodyClassName="space-y-4 text-xs"
    >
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
    </ErpDrawerFrame>
  );
}
