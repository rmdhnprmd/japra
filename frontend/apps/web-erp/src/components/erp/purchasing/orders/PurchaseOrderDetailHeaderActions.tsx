"use client";

import {
  Copy,
  Download,
  Lock,
  Mail,
  MessageCircle,
  Package,
  Pencil,
  Printer,
  Receipt,
  Send,
  Wallet,
  XCircle,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { ErpButton, ErpLinkButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  ErpRowActionMenu,
  type ErpRowActionItem,
} from "@/components/erp/shared/ui/ErpRowActionMenu";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import type { usePurchaseOrderDetail } from "./usePurchaseOrderDetail";

interface PurchaseOrderDetailHeaderActionsProps {
  state: ReturnType<typeof usePurchaseOrderDetail>;
}

export function PurchaseOrderDetailHeaderActions({
  state,
}: PurchaseOrderDetailHeaderActionsProps) {
  const router = useRouter();
  const { context } = useWorkspaceContext();
  const { order, submitting, setModalError, isCancelled } = state;
  if (!order || isCancelled) {
    return null;
  }
  const canRecordDeposit =
    ["APPROVED", "PARTIALLY_RECEIVED", "FULLY_RECEIVED"].includes(order.status) &&
    (canOperationalMutate(context, "purchasing.pay_bill") ||
      canOperationalMutate(context, "finance.pay_disbursement") ||
      canOperationalMutate(context, "approvals.approve_level1"));

  const openModal = (openFn: () => void) => () => {
    setModalError(null);
    openFn();
  };

  const showSubmitPrimary = state.canMutate && order.status === "DRAFT";
  const showGrnPrimary = !showSubmitPrimary && state.canReceiveGrn && state.isReceivable;
  const showBillPrimary =
    !showSubmitPrimary && !showGrnPrimary && state.canMutate && state.canCloseOrBill;

  const overflowActions: ErpRowActionItem[] = [
    {
      id: "print",
      label: "Print / PDF",
      icon: Printer,
      disabled: submitting,
      onSelect: () => state.printTarget.openWith(order),
    },
    {
      id: "download-pdf",
      label: state.downloadingPdf ? "Downloading PDF..." : "Download PDF",
      icon: Download,
      disabled: submitting || state.downloadingPdf,
      onSelect: () => void state.handleDownloadPdf(order),
    },
  ];

  if (state.canMutate) {
    overflowActions.push({
      id: "duplicate",
      label: "Duplicate PO",
      icon: Copy,
      disabled: submitting,
      onSelect: () => router.push(`/purchasing/orders/create?duplicate_from=${order.id}`),
    });
  }

  if (state.isApproved) {
    overflowActions.push(
      {
        id: "email",
        label: "Send Email",
        icon: Mail,
        disabled: submitting,
        onSelect: openModal(() => state.emailTarget.openWith(order)),
      },
      {
        id: "whatsapp",
        label: "Send WhatsApp",
        icon: MessageCircle,
        disabled: submitting,
        onSelect: openModal(() => state.whatsappTarget.openWith(order)),
      },
    );
  }

  if (canRecordDeposit) {
    overflowActions.push({
      id: "record-deposit",
      label: "Record Deposit (DP)",
      icon: Wallet,
      disabled: submitting,
      onSelect: () => router.push(`/purchasing/payments/create?supplier_id=${order.supplier_id}&po_id=${order.id}&mode=deposit`),
    });
  }

  if (state.canMutate && state.canCloseOrBill) {
    if (!showBillPrimary) {
      overflowActions.push({
        id: "create-bill",
        label: "Create Supplier Bill",
        icon: Receipt,
        tone: "accent",
        disabled: submitting,
        onSelect: () => router.push(`/purchasing/bills/create?po_id=${order.id}`),
      });
    }
    overflowActions.push({
      id: "close",
      label: "Close PO",
      icon: Lock,
      disabled: submitting,
      onSelect: openModal(() => state.closeTarget.openWith(order)),
    });
  }

  if (state.canMutate && order.status === "DRAFT") {
    overflowActions.push(
      { id: "edit", label: "Edit Draft", icon: Pencil, disabled: submitting, onSelect: () => void state.handleOpenEdit(order) },
      { id: "cancel", label: "Cancel Draft", icon: XCircle, tone: "danger", disabled: submitting, onSelect: openModal(() => state.cancelTarget.openWith(order)) },
    );
  }

  return (
    <>
      {showSubmitPrimary ? (
        <ErpButton
          type="button"
          variant="primary"
          size="sm"
          rounded="lg"
          disabled={submitting}
          onClick={openModal(() => state.submitTarget.openWith(order))}
          className="gap-1.5"
        >
          <Send className="size-3.5" aria-hidden />
          <span>Submit for Approval</span>
        </ErpButton>
      ) : null}
      {showGrnPrimary ? (
        <ErpLinkButton
          href={`/purchasing/grn/create?po_id=${order.id}`}
          variant="primary"
          size="sm"
          rounded="lg"
          className="gap-1.5"
        >
          <Package className="size-3.5" aria-hidden />
          <span>Record GRN</span>
        </ErpLinkButton>
      ) : null}
      {showBillPrimary ? (
        <ErpLinkButton
          href={`/purchasing/bills/create?po_id=${order.id}`}
          variant="primary"
          size="sm"
          rounded="lg"
          className="gap-1.5"
        >
          <Receipt className="size-3.5" aria-hidden />
          <span>Create Supplier Bill</span>
        </ErpLinkButton>
      ) : null}
      {overflowActions.length > 0 ? (
        <ErpRowActionMenu
          ariaLabel={`Actions for PO ${order.po_number}`}
          items={overflowActions}
          disabled={submitting}
        />
      ) : null}
    </>
  );
}

