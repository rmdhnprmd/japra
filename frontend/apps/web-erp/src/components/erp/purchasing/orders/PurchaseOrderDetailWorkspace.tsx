"use client";

import { Mail, MessageCircle, Package, Pencil, Printer, Send, XCircle } from "lucide-react";
import { ErpDocumentDetailShell } from "@/components/erp/shared/documents/ErpDocumentDetailShell";
import { ErpDocumentTraceWidget } from "@/components/erp/shared/documents/ErpDocumentTraceWidget";
import { ErpButton, ErpLinkButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpRowActionMenu, type ErpRowActionItem } from "@/components/erp/shared/ui/ErpRowActionMenu";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatEnumLabel } from "@/lib/workspace/formatters";
import {
  buildPurchaseOrderMetaItems,
  PurchaseOrderDetailLinesCard,
  PurchaseOrderDetailSidebar,
} from "./PurchaseOrderDetailContent";
import { PurchaseOrderDetailModals } from "./PurchaseOrderDetailModals";
import { usePurchaseOrderDetail } from "./usePurchaseOrderDetail";

interface PurchaseOrderDetailWorkspaceProps {
  poId: string;
}

export function PurchaseOrderDetailWorkspace({ poId }: PurchaseOrderDetailWorkspaceProps) {
  const state = usePurchaseOrderDetail(poId);
  const { order, feedback, submitting, setModalError, isCancelled } = state;

  const openModal = (openFn: () => void) => () => {
    setModalError(null);
    openFn();
  };

  const overflowActions: ErpRowActionItem[] = [];
  if (order && !isCancelled) {
    overflowActions.push({
      id: "print",
      label: "Print / PDF",
      icon: Printer,
      disabled: submitting,
      onSelect: () => state.printTarget.openWith(order),
    });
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
    if (state.canMutate && order.status === "DRAFT") {
      overflowActions.push(
        {
          id: "edit",
          label: "Edit Draft",
          icon: Pencil,
          disabled: submitting,
          onSelect: () => void state.handleOpenEdit(order),
        },
        {
          id: "cancel",
          label: "Cancel Draft",
          icon: XCircle,
          tone: "danger",
          disabled: submitting,
          onSelect: openModal(() => state.cancelTarget.openWith(order)),
        },
      );
    }
  }

  return (
    <>
      <ErpDocumentDetailShell
        backHref="/purchasing/orders"
        backLabel="Back to Purchase Orders"
        icon="purchasing"
        title={order ? order.po_number : "Purchase Order Details"}
        statusBadge={
          order ? (
            <ErpStatusBadge tone={isCancelled ? "danger" : "neutral"}>
              {formatEnumLabel(order.status)}
            </ErpStatusBadge>
          ) : undefined
        }
        subtitle={
          order ? `${order.supplier_name ?? "Supplier"} · ${order.branch_name ?? "Branch"}` : undefined
        }
        headerActions={
          order && !isCancelled ? (
            <>
              {state.canMutate && order.status === "DRAFT" ? (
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
              {state.isReceivable ? (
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
              {overflowActions.length > 0 ? (
                <ErpRowActionMenu
                  ariaLabel={`Actions for PO ${order.po_number}`}
                  items={overflowActions}
                  disabled={submitting}
                />
              ) : null}
            </>
          ) : null
        }
        loading={state.loading}
        notFound={state.notFound}
        errorMessage={feedback.errorMessage}
        notice={feedback.notice}
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        onRetry={() => void state.reload()}
        traceSlot={order ? <ErpDocumentTraceWidget trace={order.trace} /> : null}
        metadataItems={buildPurchaseOrderMetaItems(order)}
        sidebar={
          order ? (
            <PurchaseOrderDetailSidebar
              order={order}
              subtotal={state.subtotal}
              taxAmount={state.taxAmount}
            />
          ) : null
        }
      >
        {order ? <PurchaseOrderDetailLinesCard order={order} /> : null}
      </ErpDocumentDetailShell>

      <PurchaseOrderDetailModals state={state} />
    </>
  );
}
