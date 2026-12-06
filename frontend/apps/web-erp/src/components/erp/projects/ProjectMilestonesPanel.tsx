"use client";

import type { ProjectMilestoneDto } from "@japra/api-contract";
import { Plus } from "lucide-react";
import { useState } from "react";
import {
  ErpButton,
  ErpFormField,
  ErpFormSectionCard,
  ErpInput,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
import { ProjectMilestoneCard } from "./ProjectMilestoneCard";

interface ProjectMilestonesPanelProps {
  milestones: ProjectMilestoneDto[];
  actorId: string | null;
  isTrialTa: boolean;
  canManage: boolean;
  canDecideBilling: boolean;
  canIssueInvoice: boolean;
  readOnly: boolean;
  submitting: boolean;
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
}

export function ProjectMilestonesPanel({
  milestones,
  actorId,
  isTrialTa,
  canManage,
  canDecideBilling,
  canIssueInvoice,
  readOnly,
  submitting,
  onCreateMilestone,
  onOpenDeliverable,
  onRequestBilling,
  onDecideBilling,
  onOpenIssueInvoice,
}: ProjectMilestonesPanelProps) {
  const [title, setTitle] = useState("");
  const [billingAmount, setBillingAmount] = useState("5000000");
  const [dueDate, setDueDate] = useState("");

  async function handleAddMilestone(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    const ok = await onCreateMilestone({
      title: title.trim(),
      billing_amount: Number(billingAmount) || 0,
      due_date: dueDate || undefined,
      progress_pct: 0,
    });
    if (ok) setTitle("");
  }

  return (
    <ErpFormSectionCard
      title={`Milestones & Billing Termins (${milestones.length})`}
      titleAs="h3"
      description="Workflow: Attach Deliverable -> Request Billing -> BM/TA Approval -> Accountant Sales Invoice."
      descriptionClassName="text-xs"
      headerBorder={false}
      className="space-y-3 p-4"
    >
      {milestones.length === 0 ? (
        <ErpStatusBox
          variant="dashed"
          message="No milestones defined yet. Add the first deliverable termin below."
          className="px-3 py-5"
        />
      ) : (
        <div className="space-y-2.5">
          {milestones.map((m) => (
            <ProjectMilestoneCard
              key={m.id}
              milestone={m}
              actorId={actorId}
              isTrialTa={isTrialTa}
              canManage={canManage}
              canDecideBilling={canDecideBilling}
              canIssueInvoice={canIssueInvoice}
              readOnly={readOnly}
              submitting={submitting}
              onOpenDeliverable={onOpenDeliverable}
              onRequestBilling={onRequestBilling}
              onDecideBilling={onDecideBilling}
              onOpenIssueInvoice={onOpenIssueInvoice}
            />
          ))}
        </div>
      )}

      {canManage && !readOnly ? (
        <form onSubmit={handleAddMilestone} className="grid gap-2 border-t border-line pt-3 sm:grid-cols-12 sm:items-end">
          <div className="sm:col-span-5">
            <ErpFormField label="Milestone Title" required>
              <ErpInput value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Phase 1 Go-Live Handover" required />
            </ErpFormField>
          </div>
          <div className="sm:col-span-3">
            <ErpFormField label="Billing Amount (IDR)" required>
              <ErpInput mono type="number" min="0" value={billingAmount} onChange={(e) => setBillingAmount(e.target.value)} required />
            </ErpFormField>
          </div>
          <div className="sm:col-span-2">
            <ErpFormField label="Due Date">
              <ErpInput type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </ErpFormField>
          </div>
          <div className="sm:col-span-2">
            <ErpButton type="submit" variant="secondary" size="sm" className="w-full" disabled={submitting || !title.trim()}>
              <Plus className="size-3.5" aria-hidden /> Add Milestone
            </ErpButton>
          </div>
        </form>
      ) : null}
    </ErpFormSectionCard>
  );
}
