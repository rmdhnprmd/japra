"use client";

import type { PurchaseOrderDto, SupplierDto } from "@japra/api-contract";
import { Save, Send, ShieldCheck } from "lucide-react";
import { ErpDocumentSummaryRail } from "@/components/erp/shared/documents/ErpDocumentSummaryRail";
import type { EffectiveBranchInfo } from "@/components/erp/shared/utils/moduleBranchScope";
import { formatGroupedNumber } from "@/lib/workspace/formatters";
import type { DraftBillTotals } from "./supplierBillLineUtils";

type SupplierBillSubmitMode = "draft" | "submit";

interface SupplierBillSummarySidebarProps {
  branch: Pick<EffectiveBranchInfo, "code" | "name"> | null;
  supplier: SupplierDto | null;
  selectedPo: PurchaseOrderDto | null;
  vendorInvoiceNo: string;
  taxInvoiceNo: string;
  dueDate: string;
  validLineCount: number;
  totals: DraftBillTotals;
  canSubmit: boolean;
  submittingMode: SupplierBillSubmitMode | null;
  onSelectSubmitMode: (mode: SupplierBillSubmitMode) => void;
}

const REQUIRED_STEPS = 4;

/**
 * Right-hand sticky Quiet Luxury summary rail for the Supplier Bill create sheet.
 */
export function SupplierBillSummarySidebar({
  branch,
  supplier,
  selectedPo,
  vendorInvoiceNo,
  taxInvoiceNo,
  dueDate,
  validLineCount,
  totals,
  canSubmit,
  submittingMode,
  onSelectSubmitMode,
}: SupplierBillSummarySidebarProps) {
  const completedRequired = [
    Boolean(branch),
    Boolean(supplier),
    Boolean(dueDate),
    validLineCount > 0,
  ].filter(Boolean).length;
  const ready = completedRequired === REQUIRED_STEPS;

  const itemsSummary = `${validLineCount} ${validLineCount === 1 ? "line" : "lines"} · ${formatGroupedNumber(
    totals.totalQty,
  )} ${totals.totalQty === 1 ? "unit" : "units"}`;

  return (
    <ErpDocumentSummaryRail
      title="Bill Summary"
      statusLabel="Totals update as you edit bill lines"
      ready={ready}
      readyText="Ready to submit"
      draftText={`Draft · ${completedRequired}/${REQUIRED_STEPS} required`}
      totalLabel="Bill Grand Total"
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
          label: "Linked PO",
          mono: true,
          value: selectedPo ? selectedPo.po_number : "Non-PO",
        },
        {
          label: "Vendor Invoice",
          mono: true,
          value: vendorInvoiceNo.trim() || "—",
        },
        {
          label: "Faktur Pajak",
          mono: true,
          value: taxInvoiceNo.trim() || "—",
        },
        {
          label: "Due Date",
          mono: true,
          value: dueDate || "—",
        },
        {
          label: "On submit",
          value: "Finance 3-Way Match",
        },
      ]}
      governance={{
        icon: ShieldCheck,
        title: "3-Way Match Handoff",
        description: (
          <>
            Once submitted, the bill enters the Finance / Accountant (
            <span className="font-mono text-ink">AP</span>) queue to match PO, GRN, and invoice
            details before payment disbursement.
          </>
        ),
      }}
      canSubmit={canSubmit}
      submitting={submittingMode !== null}
      primaryAction={{
        icon: Send,
        label: "Save & Submit for 3-Way Match",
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
      cancelHref="/purchasing/bills"
      cancelLabel="Cancel & Return to Supplier Bills"
    />
  );
}
