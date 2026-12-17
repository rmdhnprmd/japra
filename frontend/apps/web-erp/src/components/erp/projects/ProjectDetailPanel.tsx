"use client";

import type {
  ProjectDetailResponse,
  ProjectMilestoneDto,
  ProjectsOverviewResponse,
} from "@japra/api-contract";
import { Lock } from "lucide-react";
import {
  ErpButton,
  ErpFormSectionCard,
  ErpLinkButton,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatDateId, formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";
import { ProjectMembersPanel } from "./ProjectMembersPanel";
import { ProjectMilestonesPanel } from "./ProjectMilestonesPanel";
import { PROJECT_STATUS_TONE } from "./projectStatusMeta";

interface ProjectDetailPanelProps {
  detail: ProjectDetailResponse;
  lookups: ProjectsOverviewResponse["lookups"];
  actorId: string | null;
  isTrialTa: boolean;
  canManage: boolean;
  canDecideBilling: boolean;
  canIssueInvoice: boolean;
  readOnly: boolean;
  submitting: boolean;
  onUpsertMember: (payload: {
    user_id: string;
    role_label: string;
    hourly_billing_rate: number | null;
    cost_rate_per_hour: number | null;
  }) => Promise<boolean>;
  onRemoveMember: (memberId: string) => Promise<void>;
  onCreateMilestone: (payload: {
    title: string;
    billing_amount: number;
    due_date?: string;
    progress_pct?: number;
  }) => Promise<boolean>;
  onOpenDeliverable: (milestone: ProjectMilestoneDto) => void;
  onRequestBilling: (milestone: ProjectMilestoneDto) => Promise<void>;
  onDecideBilling: (
    milestone: ProjectMilestoneDto,
    decision: "APPROVE" | "REQUEST_REVISION" | "REJECT",
  ) => Promise<void>;
  onOpenIssueInvoice: (milestone: ProjectMilestoneDto) => void;
  onOpenProfitability?: () => void;
  onCloseProject: () => Promise<void>;
}

export function ProjectDetailPanel({
  detail,
  lookups,
  actorId,
  isTrialTa,
  canManage,
  canDecideBilling,
  canIssueInvoice,
  readOnly,
  submitting,
  onUpsertMember,
  onRemoveMember,
  onCreateMilestone,
  onOpenDeliverable,
  onRequestBilling,
  onDecideBilling,
  onOpenIssueInvoice,
  onOpenProfitability,
  onCloseProject,
}: ProjectDetailPanelProps) {
  const { project, hours_breakdown: hours, members, milestones } = detail;
  const isClosed = project.status === "CLOSED";

  return (
    <div className="space-y-4">
      <ErpFormSectionCard
        title={
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-semibold text-accent">
              {project.project_code}
            </span>
            <span className="text-base font-semibold text-ink">{project.name}</span>
            <ErpStatusBadge tone={PROJECT_STATUS_TONE[project.status]}>
              {formatEnumLabel(project.status)}
            </ErpStatusBadge>
          </span>
        }
        description={`Client: ${project.customer_name ?? "Internal"} · Rate ${formatIdr(project.default_hourly_rate)}/hr · Due ${formatDateId(project.due_date)}`}
        descriptionClassName="mt-1 text-xs"
        headerBorder={false}
        className="p-4"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {onOpenProfitability ? (
              <ErpButton size="xs" variant="secondary" onClick={onOpenProfitability}>
                P&amp;L Proyek
              </ErpButton>
            ) : null}
            <ErpLinkButton
              href={`/projects/timesheets?project_id=${project.id}`}
              variant="surface"
              size="sm"
              rounded="lg"
            >
              Open Project Timesheets
            </ErpLinkButton>
            {canManage && !readOnly && !isClosed ? (
              <ErpButton
                size="xs"
                variant="secondary"
                disabled={submitting}
                onClick={() => void onCloseProject()}
              >
                <Lock className="size-3.5" aria-hidden /> Close Project
              </ErpButton>
            ) : null}
          </div>
        }
      >
        {project.description ? (
          <p className="mt-2 text-xs text-ink/80">{project.description}</p>
        ) : null}

        <div className="mt-4 grid gap-2 sm:grid-cols-4">
          <div className="rounded-xl bg-surface-2/60 p-2.5">
            <p className="text-[11px] text-muted">Budget / Logged</p>
            <p className="font-mono text-sm font-semibold text-ink">
              {hours.logged_hours.toFixed(1)}h / {hours.budget_hours.toFixed(1)}h
            </p>
          </div>
          <div className="rounded-xl bg-surface-2/60 p-2.5">
            <p className="text-[11px] text-muted">Approved / Billable</p>
            <p className="font-mono text-sm font-semibold text-ink">
              {hours.approved_hours.toFixed(1)}h / {hours.billable_hours.toFixed(1)}h
            </p>
          </div>
          <div className="rounded-xl bg-surface-2/60 p-2.5">
            <p className="text-[11px] text-muted">Remaining Hours</p>
            <p className="font-mono text-sm font-semibold text-ink">
              {hours.remaining_budget_hours.toFixed(1)}h
            </p>
          </div>
          <div className="rounded-xl bg-surface-2/60 p-2.5">
            <p className="text-[11px] text-muted">Contract / Cost Budget</p>
            <p className="font-mono text-sm font-semibold text-ink">{formatIdr(project.contract_value)}</p>
            <p className="font-mono text-[10.5px] text-muted">
              Budget: {formatIdr(project.cost_budget_amount ?? 0)}
            </p>
          </div>
        </div>
      </ErpFormSectionCard>

      <ProjectMilestonesPanel
        milestones={milestones}
        actorId={actorId}
        isTrialTa={isTrialTa}
        canManage={canManage && !isClosed}
        canDecideBilling={canDecideBilling}
        canIssueInvoice={canIssueInvoice}
        readOnly={readOnly}
        submitting={submitting}
        onCreateMilestone={onCreateMilestone}
        onOpenDeliverable={onOpenDeliverable}
        onRequestBilling={onRequestBilling}
        onDecideBilling={onDecideBilling}
        onOpenIssueInvoice={onOpenIssueInvoice}
      />

      <ProjectMembersPanel
        members={members}
        users={lookups.users}
        branchId={project.branch_id}
        canManage={canManage && !isClosed}
        readOnly={readOnly}
        submitting={submitting}
        onUpsertMember={onUpsertMember}
        onRemoveMember={onRemoveMember}
      />
    </div>
  );
}
