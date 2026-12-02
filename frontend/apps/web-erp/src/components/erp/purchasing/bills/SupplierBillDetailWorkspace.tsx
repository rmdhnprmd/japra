"use client";

import { Pencil, Send, XCircle } from "lucide-react";
import { ErpDocumentDetailShell } from "@/components/erp/shared/documents/ErpDocumentDetailShell";
import { ErpDocumentTraceWidget } from "@/components/erp/shared/documents/ErpDocumentTraceWidget";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  ErpRowActionMenu,
  type ErpRowActionItem,
} from "@/components/erp/shared/ui/ErpRowActionMenu";
import {
  buildSupplierBillMetaItems,
  SupplierBillDetailLinesCard,
  SupplierBillDetailSidebar,
} from "./SupplierBillDetailContent";
import { SupplierBillDetailModals } from "./SupplierBillDetailModals";
import { SupplierBillStatusBadge } from "./SupplierBillMobileCard";
import { useSupplierBillDetail } from "./useSupplierBillDetail";

interface SupplierBillDetailWorkspaceProps {
  billId: string;
}

export function SupplierBillDetailWorkspace({ billId }: SupplierBillDetailWorkspaceProps) {
  const state = useSupplierBillDetail(billId);
  const {
    feedback,
    bill,
    notFound,
    loading,
    reload,
    submitting,
    setModalError,
    canMutate,
    subtotal,
    taxAmount,
    outstanding,
    cancelTarget,
    submitTarget,
    handleOpenEdit,
  } = state;

  const overflowActions: ErpRowActionItem[] =
    bill && canMutate && bill.status === "DRAFT"
      ? [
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
        ]
      : [];

  return (
    <>
      <ErpDocumentDetailShell
        backHref="/purchasing/bills"
        backLabel="Back to Supplier Bills"
        icon="finance"
        title={bill ? bill.bill_number : "Supplier Bill Details"}
        statusBadge={bill ? <SupplierBillStatusBadge status={bill.status} /> : undefined}
        subtitle={
          bill
            ? `${bill.supplier_name ?? "Supplier"}${bill.po_number ? ` · PO ${bill.po_number}` : " · Direct Bill"}`
            : undefined
        }
        headerActions={
          bill && canMutate && bill.status === "DRAFT" ? (
            <>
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
              {overflowActions.length > 0 ? (
                <ErpRowActionMenu
                  ariaLabel={`Actions for bill ${bill.bill_number}`}
                  items={overflowActions}
                  disabled={submitting}
                />
              ) : null}
            </>
          ) : null
        }
        loading={loading}
        notFound={notFound}
        errorMessage={feedback.errorMessage}
        notice={feedback.notice}
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        onRetry={() => {
          void reload();
        }}
        traceSlot={bill ? <ErpDocumentTraceWidget trace={bill.trace} /> : null}
        metadataItems={bill ? buildSupplierBillMetaItems(bill) : []}
        sidebar={
          bill ? (
            <SupplierBillDetailSidebar
              bill={bill}
              subtotal={subtotal}
              taxAmount={taxAmount}
              outstanding={outstanding}
            />
          ) : null
        }
      >
        {bill ? <SupplierBillDetailLinesCard bill={bill} /> : null}
      </ErpDocumentDetailShell>

      <SupplierBillDetailModals state={state} />
    </>
  );
}
