"use client";

import {
  ArrowRightLeft,
  ArrowUpRight,
  Download,
  PackageCheck,
  Pencil,
  Printer,
  Send,
  XCircle,
} from "lucide-react";
import { ErpButton, ErpLinkButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  ErpRowActionMenu,
  type ErpRowActionItem,
} from "@/components/erp/shared/ui/ErpRowActionMenu";
import type { useSupplierBillDetail } from "./useSupplierBillDetail";

interface SupplierBillDetailHeaderActionsProps {
  state: ReturnType<typeof useSupplierBillDetail>;
  apHandoff: { label: string; variant: "primary" | "secondary" } | null;
}

export function SupplierBillDetailHeaderActions({
  state,
  apHandoff,
}: SupplierBillDetailHeaderActionsProps) {
  const {
    bill,
    canMutate,
    submitting,
    downloadingPdf,
    outstanding,
    credit,
    setModalError,
    printTarget,
    submitTarget,
    cancelTarget,
    handleDownloadPdf,
    handleCapitalizeAssets,
    handleOpenEdit,
  } = state;

  if (!bill) {
    return null;
  }

  const hasPendingCapex =
    ["APPROVED", "PARTIALLY_PAID", "PAID"].includes(bill.status) &&
    (bill.capex_lines_count ?? 0) > (bill.capitalized_assets_count ?? 0);

  const overflowActions: ErpRowActionItem[] = [];
  if (bill.status !== "CANCELLED") {
    overflowActions.push(
      {
        id: "print",
        label: "Print / PDF",
        icon: Printer,
        disabled: submitting,
        onSelect: () => printTarget.openWith(bill),
      },
      {
        id: "download-pdf",
        label: downloadingPdf ? "Downloading PDF..." : "Download PDF",
        icon: Download,
        disabled: submitting || downloadingPdf,
        onSelect: () => void handleDownloadPdf(bill),
      },
    );
    if (canMutate && bill.status === "DRAFT") {
      overflowActions.push(
        {
          id: "edit",
          label: "Edit Draft",
          icon: Pencil,
          disabled: submitting,
          onSelect: () => {
            void handleOpenEdit(bill);
          },
        },
        {
          id: "cancel",
          label: "Cancel Draft",
          icon: XCircle,
          tone: "danger",
          disabled: submitting,
          onSelect: () => {
            setModalError(null);
            cancelTarget.openWith(bill);
          },
        },
      );
    }
  }

  return (
    <>
      {hasPendingCapex ? (
        <ErpButton
          type="button"
          variant="positive"
          size="sm"
          rounded="lg"
          disabled={submitting}
          onClick={() => void handleCapitalizeAssets()}
          className="gap-1.5"
        >
          <PackageCheck className="size-3.5" aria-hidden />
          <span>Capitalize CapEx Asset</span>
        </ErpButton>
      ) : null}
      {credit.canApply &&
      credit.isEligibleBill &&
      credit.availableCredit > 0.0001 &&
      outstanding > 0.0001 ? (
        <ErpButton
          type="button"
          variant="secondary"
          size="sm"
          rounded="lg"
          disabled={submitting}
          onClick={() => {
            setModalError(null);
            credit.setApplyCreditOpen(true);
          }}
          className="gap-1.5"
        >
          <ArrowRightLeft className="size-3.5 text-accent" aria-hidden />
          <span>Apply Credit</span>
        </ErpButton>
      ) : null}
      {canMutate && bill.status === "DRAFT" ? (
        <ErpButton
          type="button"
          variant="primary"
          size="sm"
          rounded="lg"
          disabled={submitting}
          onClick={() => {
            setModalError(null);
            submitTarget.openWith(bill);
          }}
          className="gap-1.5"
        >
          <Send className="size-3.5" aria-hidden />
          <span>Submit for 3-Way Match</span>
        </ErpButton>
      ) : apHandoff ? (
        <ErpLinkButton
          href={`/finance/ap/${bill.id}`}
          variant={apHandoff.variant}
          size="sm"
          rounded="lg"
          className="gap-1.5"
        >
          <span>{apHandoff.label}</span>
          <ArrowUpRight className="size-3.5" aria-hidden />
        </ErpLinkButton>
      ) : null}
      {overflowActions.length > 0 ? (
        <ErpRowActionMenu
          ariaLabel={`Actions for bill ${bill.bill_number}`}
          items={overflowActions}
          disabled={submitting}
        />
      ) : null}
    </>
  );
}
