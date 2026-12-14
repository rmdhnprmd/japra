"use client";

import type {
  PurchaseRequisitionPriority,
  WorkspaceContextDto,
} from "@japra/api-contract";
import { ClipboardCheck, Save, Send } from "lucide-react";
import { ErpDocumentSummaryRail } from "@/components/erp/shared/documents/ErpDocumentSummaryRail";
import type { EffectiveBranchInfo } from "@/components/erp/shared/utils/moduleBranchScope";
import { formatEnumLabel } from "@/lib/workspace/formatters";

interface RequisitionCreateSidebarProps {
  user: WorkspaceContextDto["user"] | undefined;
  branch: Pick<EffectiveBranchInfo, "code" | "name"> | null;
  priority: PurchaseRequisitionPriority;
  neededByDate: string;
  department: string;
  selectedItemCount: number;
  totalQty: number;
  estimatedTotal: number;
  canSubmit: boolean;
  submittingMode: "draft" | "submit" | null;
  onSelectSubmitMode: (mode: "draft" | "submit") => void;
}

export function RequisitionCreateSidebar({
  user,
  branch,
  priority,
  neededByDate,
  department,
  selectedItemCount,
  totalQty,
  estimatedTotal,
  canSubmit,
  submittingMode,
  onSelectSubmitMode,
}: RequisitionCreateSidebarProps) {
  const completedRequired = [Boolean(branch), selectedItemCount > 0].filter(Boolean).length;
  const ready = completedRequired === 2;

  return (
    <ErpDocumentSummaryRail
      title="Requisition Summary"
      statusLabel="Estimated budget preview"
      ready={ready}
      readyText="Ready to submit"
      draftText={`Draft · ${completedRequired}/2 required`}
      totalLabel="Estimated Budget"
      totals={{
        subtotal: estimatedTotal,
        discount: 0,
        tax: 0,
        total: estimatedTotal,
      }}
      itemsSummary={`${selectedItemCount} SKU · ${totalQty} units`}
      rows={[
        { label: "Branch", value: branch ? branch.name : "—" },
        { label: "Priority", value: formatEnumLabel(priority) },
        { label: "Needed By", mono: true, value: neededByDate || "—" },
        { label: "Department", value: department.trim() || "General" },
        { label: "On Submit", value: "Approval Inbox" },
      ]}
      signatureUser={user}
      signatureTitle="Requester Signature"
      governance={{
        icon: ClipboardCheck,
        title: "Sourcing Workflow",
        description:
          "After approval in the Approval Inbox, this requisition can be sourced into a multi-vendor RFQ or converted directly into a Purchase Order.",
      }}
      canSubmit={canSubmit}
      submitting={submittingMode !== null}
      primaryAction={{
        icon: Send,
        label: "Save & Submit for Approval",
        pendingLabel: "Submitting...",
        isPending: submittingMode === "submit",
        onClick: () => onSelectSubmitMode("submit"),
      }}
      secondaryAction={{
        icon: Save,
        label: "Save as Draft",
        pendingLabel: "Saving Draft...",
        isPending: submittingMode === "draft",
        onClick: () => onSelectSubmitMode("draft"),
      }}
      cancelHref="/purchasing/requisitions"
      cancelLabel="Cancel & Return to Requisitions"
    />
  );
}
