"use client";

import type { ApprovalItemDto } from "@japra/api-contract";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { ErpDrawerFrame } from "@/components/erp/shared/overlays/ErpDrawerFrame";
import { ErpDrawer } from "@/components/erp/shared/overlays/ErpOverlay";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatDateTimeId, formatEnumLabel } from "@/lib/workspace/formatters";
import { ApprovalAuditTimeline } from "./ApprovalAuditTimeline";
import { ApprovalDecisionForm } from "../actions/ApprovalDecisionForm";
import { ApprovalResubmitCard } from "../actions/ApprovalResubmitCard";
import { isApprovalQueueStatus } from "../approvalDisplayUtils";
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
  const { submitting: isPending, runMutation } = useErpMutation(undefined, {
    onBefore: onBeforeAction,
  });

  const slaBadgeTone =
    item.status === "APPROVED"
      ? "mint"
      : item.status === "REJECTED"
        ? "danger"
        : item.sla_paused_at
          ? "warning"
          : item.is_overdue
            ? "danger"
            : "mint";
  const slaBadgeLabel =
    item.status === "APPROVED" || item.status === "REJECTED"
      ? `${formatEnumLabel(item.status)} · Target ${formatDateTimeId(item.sla_due_at)}`
      : item.sla_paused_at
        ? `SLA Paused · ${formatDateTimeId(item.sla_paused_at)}`
        : item.is_overdue
          ? `SLA Overdue · Due ${formatDateTimeId(item.sla_due_at)}`
          : `SLA On-time · Due ${formatDateTimeId(item.sla_due_at)}`;

  return (
    <ErpDrawerFrame
      eyebrow={`${formatEnumLabel(item.subject_type)} · Tier ${item.tier_level} · v${item.version}`}
      eyebrowClassName="font-sans text-[10.5px] uppercase tracking-wider"
      title={item.subject_reference ?? item.id.slice(0, 8)}
      titleClassName="mt-1 text-lg"
      subtitle={
        <div className="space-y-1.5">
          <p>{item.subject_summary}</p>
          <div className="flex flex-wrap items-center gap-1.5">
            <ErpStatusBadge tone={slaBadgeTone} className="px-2">
              {slaBadgeLabel}
            </ErpStatusBadge>
          </div>
        </div>
      }
      onClose={onClose}
      closeLabel="Close panel"
      bodyClassName="space-y-4 text-xs"
    >
      <ApprovalSummaryCard item={item} />

      <ApprovalSubjectDetailsCard details={item.subject_details} />

      {isApprovalQueueStatus(item.status) ? (
        <ApprovalDecisionForm
          item={item}
          isTa={isTa}
          isPending={isPending}
          runMutation={runMutation}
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
          runMutation={runMutation}
          onError={onError}
          onCompleted={onCompleted}
        />
      ) : null}

      <ApprovalAuditTimeline timeline={item.timeline} />
    </ErpDrawerFrame>
  );
}
