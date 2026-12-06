"use client";

import type { CustomerDto, WorkspaceContextDto } from "@japra/api-contract";
import { PackageCheck, Save, Send } from "lucide-react";
import type { SalesOrderPaymentTerms } from "@/components/erp/sales/orders/SalesOrderDetailsSection";
import type { DraftSalesTotals } from "@/components/erp/sales/shared/salesLineUtils";
import { ErpDocumentSummaryRail } from "@/components/erp/shared/documents/ErpDocumentSummaryRail";
import type { EffectiveBranchInfo } from "@/components/erp/shared/utils/moduleBranchScope";

type SalesOrderSubmitMode = "draft" | "submit";

interface SalesOrderSummarySidebarProps {
  user: WorkspaceContextDto["user"] | undefined;
  branch: Pick<EffectiveBranchInfo, "code" | "name"> | null;
  customer: CustomerDto | null;
  paymentTermsType: SalesOrderPaymentTerms;
  hasSpecialDiscount: boolean;
  selectedItemCount: number;
  totals: DraftSalesTotals;
  canSubmit: boolean;
  submittingMode: SalesOrderSubmitMode | null;
  onSelectSubmitMode: (mode: SalesOrderSubmitMode) => void;
}

const REQUIRED_STEPS = 3;

export function SalesOrderSummarySidebar({
  user,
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
  const completedRequired = [Boolean(branch), Boolean(customer), selectedItemCount > 0].filter(
    Boolean,
  ).length;
  const ready = completedRequired === REQUIRED_STEPS;
  const needsApproval = paymentTermsType === "CREDIT" || hasSpecialDiscount;

  const itemsSummary = `${selectedItemCount} SKU · ${totals.totalQty} ${
    totals.totalQty === 1 ? "unit" : "units"
  }`;

  return (
    <ErpDocumentSummaryRail
      title="Sales Order Summary"
      statusLabel="Totals update as you edit items"
      ready={ready}
      readyText="Ready to submit"
      draftText={`Draft · ${completedRequired}/${REQUIRED_STEPS} required`}
      totalLabel="Order Grand Total"
      totals={totals}
      itemsSummary={itemsSummary}
      rows={[
        { label: "Branch", value: branch ? branch.name : "—" },
        {
          label: "Customer",
          value: customer ? customer.name : "Not selected",
          avatar: customer ? { src: customer.avatar_data_url, name: customer.name } : undefined,
        },
        {
          label: "Terms",
          mono: true,
          value: paymentTermsType === "CREDIT" ? "CREDIT" : "CASH",
        },
        {
          label: "On submit",
          value: needsApproval ? "Approval Inbox" : "Confirms immediately",
        },
      ]}
      signatureUser={user}
      signatureTitle="Sales Order Creator Signature"
      signatureMissingDescription="Set up your signature in Settings to attach it automatically to draft, submitted, and confirmed Sales Orders."
      governance={{
        icon: PackageCheck,
        title: "Stock Reservation",
        description: (
          <>
            Drafts leave stock unreserved. Submitting reserves{" "}
            <span className="font-mono text-ink">committed_qty</span> at the selected branch:
            undiscounted Cash orders confirm right away, Credit or discounted orders wait in the
            Approval Inbox.
          </>
        ),
      }}
      canSubmit={canSubmit}
      submitting={submittingMode !== null}
      primaryAction={{
        icon: Send,
        label: needsApproval ? "Save & Submit for Approval" : "Save & Confirm Order",
        pendingLabel: "Creating & Submitting...",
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
      cancelHref="/sales/orders"
      cancelLabel="Cancel & Return to Sales Orders"
    />
  );
}
