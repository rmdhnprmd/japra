"use client";

import type { SupplierDto, WorkspaceContextDto } from "@japra/api-contract";
import { Save, Send, Truck } from "lucide-react";
import { ErpDocumentSummaryRail } from "@/components/erp/shared/documents/ErpDocumentSummaryRail";
import type { EffectiveBranchInfo } from "@/components/erp/shared/utils/moduleBranchScope";
import type { DraftPoTotals } from "./purchaseOrderLineUtils";

type PurchaseOrderSubmitMode = "draft" | "submit";

interface PurchaseOrderSummarySidebarProps {
  user: WorkspaceContextDto["user"] | undefined;
  branch: Pick<EffectiveBranchInfo, "code" | "name"> | null;
  supplier: SupplierDto | null;
  deliveryDate: string;
  selectedItemCount: number;
  totals: DraftPoTotals;
  canSubmit: boolean;
  submittingMode: PurchaseOrderSubmitMode | null;
  onSelectSubmitMode: (mode: PurchaseOrderSubmitMode) => void;
}

const REQUIRED_STEPS = 3;

export function PurchaseOrderSummarySidebar({
  user,
  branch,
  supplier,
  deliveryDate,
  selectedItemCount,
  totals,
  canSubmit,
  submittingMode,
  onSelectSubmitMode,
}: PurchaseOrderSummarySidebarProps) {
  const completedRequired = [Boolean(branch), Boolean(supplier), selectedItemCount > 0].filter(
    Boolean,
  ).length;
  const ready = completedRequired === REQUIRED_STEPS;

  const itemsSummary = `${selectedItemCount} SKU · ${totals.totalQty} ${
    totals.totalQty === 1 ? "unit" : "units"
  }`;

  return (
    <ErpDocumentSummaryRail
      title="Purchase Order Summary"
      statusLabel="Totals update as you edit items"
      ready={ready}
      readyText="Ready to submit"
      draftText={`Draft · ${completedRequired}/${REQUIRED_STEPS} required`}
      totalLabel="Order Grand Total"
      totals={{
        subtotal: totals.subtotal,
        discount: 0,
        tax: totals.tax,
        total: totals.total,
      }}
      itemsSummary={itemsSummary}
      rows={[
        { label: "Branch", value: branch ? branch.name : "—" },
        {
          label: "Supplier",
          value: supplier ? supplier.name : "Not selected",
          avatar: supplier ? { src: supplier.avatar_data_url, name: supplier.name } : undefined,
        },
        {
          label: "Terms",
          mono: true,
          value: supplier ? `NET ${supplier.payment_terms_days}d` : "—",
        },
        {
          label: "Expected Delivery",
          mono: true,
          value: deliveryDate || "—",
        },
        {
          label: "On submit",
          value: "Approval Inbox",
        },
      ]}
      signatureUser={user}
      signatureTitle="PO Creator Signature"
      signatureMissingDescription="Set up your signature in Settings to attach it automatically to draft and submitted POs."
      governance={{
        icon: Truck,
        title: "Purchasing Flow",
        description: (
          <>
            Draft POs can still be edited or cancelled. Once{" "}
            <span className="font-mono text-ink">APPROVED</span> in the Approval Inbox, you can
            print the official PDF, send it to the supplier via email or WhatsApp, and record goods
            receipt (GRN).
          </>
        ),
      }}
      canSubmit={canSubmit}
      submitting={submittingMode !== null}
      primaryAction={{
        icon: Send,
        label: "Save & Submit for Approval",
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
      cancelHref="/purchasing/orders"
      cancelLabel="Cancel & Return to Purchase Orders"
    />
  );
}
