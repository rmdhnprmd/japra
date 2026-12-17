"use client";

import { Ban, CheckCircle2, Download, FileCheck2, Hash, Printer, RotateCcw, ShieldAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import type { RefObject } from "react";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  ErpRowActionMenu,
  type ErpRowActionItem,
} from "@/components/erp/shared/ui/ErpRowActionMenu";
import type { useSalesInvoiceDetail } from "./useSalesInvoiceDetail";

type SalesInvoiceDetailViewModel = ReturnType<typeof useSalesInvoiceDetail>;

export function SalesInvoiceDetailHeaderActions({
  vm,
  canEscalateAr,
  actionsTriggerRef,
  onOpenEscalateModal,
}: {
  vm: SalesInvoiceDetailViewModel;
  canEscalateAr: boolean;
  actionsTriggerRef: RefObject<HTMLButtonElement | null>;
  onOpenEscalateModal: (fromMenu?: boolean) => void;
}) {
  const router = useRouter();
  const { invoice } = vm;

  if (!invoice) return null;

  const showIssuePrimary = Boolean(vm.canCreateInvoice && vm.isDraft);
  const showVerifyPrimary = Boolean(
    !showIssuePrimary && vm.canVerifyAr && vm.isVerifiable,
  );
  const showEscalatePrimary = Boolean(
    !showIssuePrimary && !showVerifyPrimary && canEscalateAr && vm.isVerifiable,
  );

  const overflowActions: ErpRowActionItem[] = [
    {
      id: "print",
      label: "Print / PDF",
      icon: Printer,
      disabled: vm.submitting,
      onSelect: () => vm.printTarget.openWith(invoice),
    },
    {
      id: "download",
      label: vm.downloadingPdf ? "Downloading PDF..." : "Download PDF",
      icon: Download,
      disabled: vm.submitting || vm.downloadingPdf,
      onSelect: () => void vm.handleDownloadPdf(),
    },
  ];

  if (canEscalateAr && vm.isVerifiable) {
    overflowActions.push({
      id: "escalate-ar",
      label: "Escalate to Tenant Admin",
      icon: ShieldAlert,
      disabled: vm.submitting,
      onSelect: () => onOpenEscalateModal(true),
    });
  }

  if (
    vm.canCreateInvoice &&
    invoice.status !== "VOIDED" &&
    !invoice.tax_invoice_no
  ) {
    overflowActions.push({
      id: "allocate-nsfp",
      label: "Allocate NSFP (Faktur Pajak)",
      icon: Hash,
      disabled: vm.submitting,
      onSelect: () => void vm.handleAllocateNsfp(),
    });
  }

  if (
    vm.canCreateCreditNote &&
    invoice.status !== "VOIDED" &&
    invoice.status !== "DRAFT"
  ) {
    overflowActions.push({
      id: "create-cn",
      label: "Create Credit Note",
      icon: RotateCcw,
      disabled: vm.submitting,
      onSelect: () =>
        router.push(`/sales/credit-notes/create?invoice_id=${invoice.id}`),
    });
  }

  if (vm.canCreateInvoice && vm.isDraft) {
    overflowActions.push({
      id: "cancel-draft",
      label: "Cancel Draft",
      icon: Ban,
      tone: "danger",
      disabled: vm.submitting,
      onSelect: vm.openCancelModal,
    });
  }

  if (
    !showIssuePrimary &&
    !showVerifyPrimary &&
    !showEscalatePrimary &&
    overflowActions.length === 0
  ) {
    return null;
  }

  return (
    <>
      {showIssuePrimary ? (
        <ErpButton
          type="button"
          variant="primary"
          size="sm"
          rounded="lg"
          disabled={vm.submitting}
          className="gap-1.5"
          onClick={() => void vm.handleIssueInvoice()}
        >
          <FileCheck2 className="size-3.5" aria-hidden />
          <span>{vm.submitting ? "Issuing..." : "Issue Invoice"}</span>
        </ErpButton>
      ) : null}
      {showVerifyPrimary ? (
        <ErpButton
          type="button"
          variant="primary"
          size="sm"
          rounded="lg"
          disabled={vm.submitting}
          className="gap-1.5"
          aria-expanded={vm.showVerifyPanel}
          aria-controls="verify-ar-section"
          onClick={() => vm.setShowVerifyPanel((prev) => !prev)}
        >
          <CheckCircle2 className="size-3.5" aria-hidden />
          <span>{vm.showVerifyPanel ? "Hide AR Form" : "Verify AR"}</span>
        </ErpButton>
      ) : null}
      {showEscalatePrimary ? (
        <ErpButton
          type="button"
          variant="secondary"
          size="sm"
          rounded="lg"
          disabled={vm.submitting}
          className="gap-1.5"
          onClick={() => onOpenEscalateModal()}
        >
          <ShieldAlert className="size-3.5" aria-hidden />
          <span>Escalate to Tenant Admin</span>
        </ErpButton>
      ) : null}
      {overflowActions.length > 0 ? (
        <ErpRowActionMenu
          ariaLabel={`Actions for invoice ${invoice.invoice_number}`}
          items={overflowActions}
          disabled={vm.submitting}
          triggerRef={actionsTriggerRef}
        />
      ) : null}
    </>
  );
}
