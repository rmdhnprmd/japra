"use client";

import type { WorkspaceContextDto } from "@japra/api-contract";
import { Scale, Save, Send } from "lucide-react";
import { ErpDocumentSummaryRail } from "@/components/erp/shared/documents/ErpDocumentSummaryRail";
import type { EffectiveBranchInfo } from "@/components/erp/shared/utils/moduleBranchScope";

interface RfqCreateSidebarProps {
  user: WorkspaceContextDto["user"] | undefined;
  branch: Pick<EffectiveBranchInfo, "code" | "name"> | null;
  title: string;
  deadline: string;
  sourcePrNumber?: string | null;
  invitedCount: number;
  lineCount: number;
  estimatedTargetTotal: number;
  canSubmit: boolean;
  submittingMode: "draft" | "open" | null;
  onSelectSubmitMode: (mode: "draft" | "open") => void;
}

export function RfqCreateSidebar({
  user,
  branch,
  title,
  deadline,
  sourcePrNumber,
  invitedCount,
  lineCount,
  estimatedTargetTotal,
  canSubmit,
  submittingMode,
  onSelectSubmitMode,
}: RfqCreateSidebarProps) {
  const completed = [
    Boolean(branch),
    Boolean(title.trim()),
    invitedCount > 0,
    lineCount > 0,
  ].filter(Boolean).length;

  return (
    <ErpDocumentSummaryRail
      title="RFQ Tender Summary"
      statusLabel="Vendor comparison readiness"
      ready={completed === 4}
      readyText="Ready to open"
      draftText={`Draft · ${completed}/4 required`}
      totalLabel="Target Est. Value"
      totals={{
        subtotal: estimatedTargetTotal,
        discount: 0,
        tax: 0,
        total: estimatedTargetTotal,
      }}
      itemsSummary={`${lineCount} SKU · ${invitedCount} supplier(s)`}
      rows={[
        { label: "Branch", value: branch ? branch.name : "—" },
        { label: "Origin PR", mono: Boolean(sourcePrNumber), value: sourcePrNumber || "Standalone" },
        { label: "Deadline", mono: true, value: deadline || "Open" },
        { label: "Invited Vendors", mono: true, value: String(invitedCount) },
      ]}
      signatureUser={user}
      signatureTitle="RFQ Creator"
      governance={{
        icon: Scale,
        title: "Competitive Bidding",
        description:
          "Open the RFQ to invite vendors and record their line-by-line quotes. Awarding the winning supplier automatically generates a Purchase Order.",
      }}
      canSubmit={canSubmit}
      submitting={submittingMode !== null}
      primaryAction={{
        icon: Send,
        label: "Create & Open RFQ",
        pendingLabel: "Opening RFQ...",
        isPending: submittingMode === "open",
        onClick: () => onSelectSubmitMode("open"),
      }}
      secondaryAction={{
        icon: Save,
        label: "Save as Draft",
        pendingLabel: "Saving Draft...",
        isPending: submittingMode === "draft",
        onClick: () => onSelectSubmitMode("draft"),
      }}
      cancelHref="/purchasing/rfqs"
      cancelLabel="Cancel & Return to RFQs"
    />
  );
}
