"use client";

import type { CustomerDto } from "@japra/api-contract";
import { Save, Send } from "lucide-react";
import { SalesDocumentSummarySidebar } from "@/components/erp/sales/shared/SalesDocumentSummarySidebar";
import type { DraftSalesTotals } from "@/components/erp/sales/shared/salesLineUtils";
import type { EffectiveBranchInfo } from "@/components/erp/shared/utils/moduleBranchScope";

interface SalesOrderSummarySidebarProps {
  branch: Pick<EffectiveBranchInfo, "code" | "name"> | null;
  customer: CustomerDto | null;
  paymentTermsType: "CASH" | "CREDIT";
  hasSpecialDiscount: boolean;
  selectedItemCount: number;
  totals: DraftSalesTotals;
  canSubmit: boolean;
  submittingMode: "draft" | "submit" | null;
  onSelectSubmitMode: (mode: "draft" | "submit") => void;
}

export function SalesOrderSummarySidebar({
  branch,
  customer,
  paymentTermsType,
  hasSpecialDiscount,
  selectedItemCount,
  totals,
  canSubmit,
  submittingMode,
  onSelectSubmitMode,
}: SalesOrderSummarySidebarProps) {
  return (
    <SalesDocumentSummarySidebar
      title="Sales Order Summary"
      branch={branch}
      customer={customer}
      extraRows={[
        {
          label: "Terms",
          mono: true,
          value: paymentTermsType === "CREDIT" ? "CREDIT (Approval)" : "CASH (Immediate)",
        },
        {
          label: "Special Discount",
          value: hasSpecialDiscount ? "Yes" : "No",
        },
      ]}
      selectedItemCount={selectedItemCount}
      totals={totals}
      cancelHref="/sales/orders"
      canSubmit={canSubmit}
      submitting={submittingMode !== null}
      primaryAction={{
        icon: Save,
        label: "Save Sales Order Draft",
        pendingLabel: "Saving Draft...",
        isPending: submittingMode === "draft",
        onClick: () => onSelectSubmitMode("draft"),
      }}
      secondaryAction={{
        icon: Send,
        label: "Save & Submit Order",
        pendingLabel: "Creating & Submitting...",
        isPending: submittingMode === "submit",
        onClick: () => onSelectSubmitMode("submit"),
      }}
      flowNoticeTitle="Sales Order Flow"
      flowNotice={
        <>
          Draft Sales Orders keep stock unreserved until submitted. Submitting reserves{" "}
          <span className="font-mono text-ink">committed_qty</span>: un-discounted Cash
          orders confirm immediately, while Credit or Special Discount orders route to
          the Approval Inbox.
        </>
      }
    />
  );
}
