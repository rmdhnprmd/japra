"use client";

import type { ApprovalItemDto } from "@japra/api-contract";
import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { ErpDocumentAuditCard } from "@/components/erp/shared/documents/ErpDocumentAuditCard";
import { ErpSplitFormCanvas } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { ErpDrawerFrame } from "@/components/erp/shared/overlays/ErpDrawerFrame";
import { ErpDrawer } from "@/components/erp/shared/overlays/ErpOverlay";
import { ErpSlaWidget } from "@/components/erp/shared/sla/ErpSlaWidget";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatEnumLabel } from "@/lib/workspace/formatters";
import { ApprovalDecisionForm } from "../actions/ApprovalDecisionForm";
import { ApprovalResubmitCard } from "../actions/ApprovalResubmitCard";
import {
  APPROVAL_STATUS_TONE,
  buildApprovalAuditEntries,
  isApprovalQueueStatus,
  resolveApprovalSourceHref,
} from "../approvalDisplayUtils";
import { ApprovalSubjectDetailsCard } from "./ApprovalSubjectDetailsCard";
import { ApprovalSummaryCard } from "./ApprovalSummaryCard";

interface ApprovalDetailDrawerProps {
  open: boolean;
  item: ApprovalItemDto | null;
  isTa: boolean;
  isApprover?: boolean;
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
  isApprover = true,
  onClose,
  onExited,
  onBeforeAction,
  onError,
  onValidationError,
  onCompleted,
}: ApprovalDetailDrawerProps) {
  const { submitting: isPending, runMutation } = useErpMutation(undefined, {
    onBefore: onBeforeAction,
  });

  const reference = item ? (item.subject_reference ?? item.id.slice(0, 8)) : "Approval Preview";
  const sourceHref = item ? resolveApprovalSourceHref(item) : null;
  const subtitle = item
    ? `${formatEnumLabel(item.subject_type)}${item.subject_summary ? ` — ${item.subject_summary}` : ""}`
    : undefined;

  return (
    <ErpDrawer
      open={open && Boolean(item)}
      onClose={onClose}
      onExited={onExited}
      ariaLabelledBy="approval-preview-drawer-title"
      panelClassName="h-full w-full max-w-2xl"
    >
      <ErpDrawerFrame
        title={reference}
        titleId="approval-preview-drawer-title"
        titleClassName="text-[15px] font-semibold tracking-tight text-ink"
        titleBadge={
          item ? (
            <div className="flex flex-wrap items-center gap-2">
              <ErpStatusBadge
                tone={APPROVAL_STATUS_TONE[item.status] ?? "surface"}
                className="px-2"
              >
                {formatEnumLabel(item.status)}
              </ErpStatusBadge>
              <span className="font-mono text-[11px] tabular-nums text-muted">
                Tier {item.tier_level} · v{item.version}
              </span>
            </div>
          ) : undefined
        }
        subtitle={subtitle}
        onClose={onClose}
        closeLabel="Close approval preview"
        closeDisabled={isPending}
        surface="surface"
        headerClassName="bg-bg/45 px-5 py-4 sm:px-7"
        bodyClassName="p-0"
        footer={
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-line bg-bg/55 px-5 py-3.5 sm:px-7">
            <div className="min-w-0 text-xs text-muted">
              {item ? (
                <div className="flex flex-wrap items-center gap-3">
                  <Link
                    href={`/approvals/${item.id}`}
                    className="inline-flex items-center gap-1 text-xs font-medium text-ink transition hover:text-accent"
                  >
                    <span>Full Details</span>
                    <ArrowUpRight className="size-3.5 text-muted" aria-hidden />
                  </Link>
                  {sourceHref ? (
                    <>
                      <span aria-hidden className="h-3 w-px bg-line-strong/80" />
                      <Link
                        href={sourceHref}
                        className="inline-flex items-center gap-1 text-xs font-medium text-muted transition hover:text-ink"
                      >
                        <span>Open Document</span>
                        <ArrowUpRight className="size-3.5" aria-hidden />
                      </Link>
                    </>
                  ) : null}
                </div>
              ) : null}
            </div>

            <ErpButton
              type="button"
              variant="secondary"
              size="md"
              rounded="xl"
              onClick={onClose}
              disabled={isPending}
              className="bg-surface px-4"
            >
              Close
            </ErpButton>
          </div>
        }
      >
        {item ? (
          <ApprovalDetailPreviewCanvas
            key={`${item.id}-${item.version}`}
            item={item}
            isTa={isTa}
            isApprover={isApprover}
            isPending={isPending}
            runMutation={runMutation}
            onBeforeAction={onBeforeAction}
            onError={onError}
            onValidationError={onValidationError}
            onCompleted={onCompleted}
          />
        ) : null}
      </ErpDrawerFrame>
    </ErpDrawer>
  );
}

interface ApprovalDetailPreviewCanvasProps
  extends Omit<ApprovalDetailDrawerProps, "open" | "onExited" | "onClose" | "item"> {
  item: ApprovalItemDto;
  isPending: boolean;
  runMutation: ReturnType<typeof useErpMutation>["runMutation"];
}

function ApprovalDetailPreviewCanvas({
  item,
  isTa,
  isApprover = true,
  isPending,
  runMutation,
  onBeforeAction,
  onError,
  onValidationError,
  onCompleted,
}: ApprovalDetailPreviewCanvasProps) {
  const showDecisionForm = isApprover && isApprovalQueueStatus(item.status);

  return (
    <ErpSplitFormCanvas className="px-5 py-5 sm:px-7 sm:py-6 lg:px-7 lg:py-6">
      <section className="py-5 first:pt-0 last:pb-0">
        <ApprovalSummaryCard item={item} variant="sheet" />
      </section>

      {item.sla ? (
        <section className="py-4 first:pt-0 last:pb-0">
          <ErpSlaWidget
            sla={item.sla}
            hideApprovalLink
            variant="sheet"
            className="border-b-0 pb-0"
          />
        </section>
      ) : null}

      {item.subject_details ? (
        <section className="py-5 first:pt-0 last:pb-0">
          <ApprovalSubjectDetailsCard details={item.subject_details} variant="sheet" />
        </section>
      ) : null}

      {showDecisionForm ? (
        <section className="py-5 first:pt-0 last:pb-0">
          <ApprovalDecisionForm
            item={item}
            isTa={isTa}
            isPending={isPending}
            variant="sheet"
            runMutation={runMutation}
            onBeforeAction={onBeforeAction}
            onError={onError}
            onValidationError={onValidationError}
            onCompleted={onCompleted}
          />
        </section>
      ) : null}

      {item.can_resubmit ? (
        <section className="py-5 first:pt-0 last:pb-0">
          <ApprovalResubmitCard
            item={item}
            isPending={isPending}
            variant="sheet"
            runMutation={runMutation}
            onError={onError}
            onCompleted={onCompleted}
          />
        </section>
      ) : null}

      <section className="py-5 first:pt-0 last:pb-0">
        <ErpDocumentAuditCard
          variant="sheet"
          entries={buildApprovalAuditEntries(item)}
          timeline={item.timeline}
        />
      </section>
    </ErpSplitFormCanvas>
  );
}
