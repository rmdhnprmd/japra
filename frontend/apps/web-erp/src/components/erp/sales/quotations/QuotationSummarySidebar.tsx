"use client";

import type { CustomerDto, WorkspaceContextDto } from "@japra/api-contract";
import { ClipboardList, Save, Send } from "lucide-react";
import type { DraftSalesTotals } from "@/components/erp/sales/shared/salesLineUtils";
import { ErpDocumentSummaryRail } from "@/components/erp/shared/documents/ErpDocumentSummaryRail";
import type { EffectiveBranchInfo } from "@/components/erp/shared/utils/moduleBranchScope";
import { formatDateId } from "@/lib/workspace/formatters";

interface QuotationSummarySidebarProps {
  user: WorkspaceContextDto["user"] | undefined;
  branch: Pick<EffectiveBranchInfo, "code" | "name"> | null;
  customer: CustomerDto | null;
  validUntil: string;
  selectedItemCount: number;
  totals: DraftSalesTotals;
  canSubmit: boolean;
  submittingMode: "draft" | "send" | null;
  onSelectSubmitMode: (mode: "draft" | "send") => void;
}

export function QuotationSummarySidebar({
  user,
  branch,
  customer,
  validUntil,
  selectedItemCount,
  totals,
  canSubmit,
  submittingMode,
  onSelectSubmitMode,
}: QuotationSummarySidebarProps) {
  const completedRequired = [
    Boolean(branch),
    Boolean(customer),
    Boolean(validUntil),
    selectedItemCount > 0,
  ].filter(Boolean).length;

  const ready = completedRequired === 4;
  const itemsSummary = `${selectedItemCount} SKU · ${totals.totalQty} ${
    totals.totalQty === 1 ? "unit" : "units"
  }`;

  return (
    <ErpDocumentSummaryRail
      title="Quotation Summary"
      statusLabel="Live estimate updated as items change"
      ready={ready}
      readyText="Ready to issue"
      draftText={`Draft · ${completedRequired}/4 required`}
      totalLabel="Estimated Grand Total"
      totals={totals}
      itemsSummary={itemsSummary}
      rows={[
        {
          label: "Branch",
          value: branch ? branch.name : "—",
        },
        {
          label: "Customer",
          value: customer ? customer.name : "Not selected",
          avatar: customer
            ? { src: customer.avatar_data_url, name: customer.name }
            : undefined,
        },
        {
          label: "Valid Until",
          mono: true,
          value: validUntil ? formatDateId(validUntil) : "—",
        },
      ]}
      signatureUser={user}
      signatureTitle="Quotation Creator Signature"
      signatureMissingDescription="Set up your signature in Settings to attach it automatically to draft and sent quotations."
      governance={{
        icon: ClipboardList,
        title: "Quotation Flow",
        description: (
          <>
            Draft quotations can be reviewed before marking them as{" "}
            <span className="font-mono text-ink">SENT</span> to the customer. Once{" "}
            <span className="font-mono text-ink">SENT</span> or{" "}
            <span className="font-mono text-ink">ACCEPTED</span>, convert the quote into a
            Sales Order in one click.
          </>
        ),
      }}
      canSubmit={canSubmit}
      submitting={submittingMode !== null}
      primaryAction={{
        icon: Send,
        label: "Save & Mark as Sent",
        pendingLabel: "Creating & Marking Sent...",
        isPending: submittingMode === "send",
        onClick: () => onSelectSubmitMode("send"),
      }}
      secondaryAction={{
        icon: Save,
        label: "Save as Draft",
        pendingLabel: "Saving Draft...",
        isPending: submittingMode === "draft",
        onClick: () => onSelectSubmitMode("draft"),
      }}
      cancelHref="/sales/quotations"
      cancelLabel="Cancel & Return to Quotations"
    />
  );
}
