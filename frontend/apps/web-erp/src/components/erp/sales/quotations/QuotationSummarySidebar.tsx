"use client";

import type { CustomerDto } from "@japra/api-contract";
import { Save, Send } from "lucide-react";
import { SalesDocumentSummarySidebar } from "@/components/erp/sales/shared/SalesDocumentSummarySidebar";
import type { DraftSalesTotals } from "@/components/erp/sales/shared/salesLineUtils";
import type { EffectiveBranchInfo } from "@/components/erp/shared/utils/moduleBranchScope";
import { formatDateId } from "@/lib/workspace/formatters";

interface QuotationSummarySidebarProps {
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
  branch,
  customer,
  validUntil,
  selectedItemCount,
  totals,
  canSubmit,
  submittingMode,
  onSelectSubmitMode,
}: QuotationSummarySidebarProps) {
  return (
    <SalesDocumentSummarySidebar
      title="Quotation Summary"
      branch={branch}
      customer={customer}
      extraRows={[
        {
          label: "Valid Until",
          mono: true,
          value: validUntil ? formatDateId(validUntil) : "—",
        },
      ]}
      selectedItemCount={selectedItemCount}
      totals={totals}
      cancelHref="/sales/quotations"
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
      flowNoticeTitle="Quotation Flow"
      flowNotice={
        <>
          Draft quotations can be reviewed before marking them as{" "}
          <span className="font-mono text-ink">SENT</span> to the customer. Once{" "}
          <span className="font-mono text-ink">SENT</span> or{" "}
          <span className="font-mono text-ink">ACCEPTED</span>, convert the quote into a
          Sales Order in one click.
        </>
      }
    />
  );
}
