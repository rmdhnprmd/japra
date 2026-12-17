"use client";

import { SupplierApplyCreditModal } from "@/components/erp/purchasing/suppliers/SupplierApplyCreditModal";
import { ErpSheetConfirmModal } from "@/components/erp/shared/overlays/ErpSheetModal";
import { formatIdr } from "@/lib/workspace/formatters";
import { SupplierBillCancelModal } from "./SupplierBillCancelModal";
import { SupplierBillEditModal } from "./SupplierBillEditModal";
import { SupplierBillPrintModal } from "./SupplierBillPrintModal";
import type { useSupplierBillDetail } from "./useSupplierBillDetail";

type BillDetailState = ReturnType<typeof useSupplierBillDetail>;

export function SupplierBillDetailModals({ state }: { state: BillDetailState }) {
  const {
    bill,
    outstanding,
    credit,
    submitting,
    modalError,
    setModalError,
    suppliers,
    orders,
    editTarget,
    cancelTarget,
    submitTarget,
    printTarget,
    handleUpdate,
    handleCancel,
    handleConfirmSubmit,
  } = state;

  const submitBill = submitTarget.target;

  return (
    <>
      <SupplierBillEditModal
        open={editTarget.open}
        bill={editTarget.target}
        suppliers={suppliers}
        orders={orders}
        submitting={submitting}
        errorMessage={modalError}
        onClose={() => {
          setModalError(null);
          editTarget.close();
        }}
        onExited={editTarget.clear}
        onSubmit={handleUpdate}
      />

      <SupplierBillCancelModal
        open={cancelTarget.open}
        bill={cancelTarget.target}
        submitting={submitting}
        errorMessage={modalError}
        onClose={() => {
          setModalError(null);
          cancelTarget.close();
        }}
        onExited={cancelTarget.clear}
        onConfirm={handleCancel}
      />

      <ErpSheetConfirmModal
        open={submitTarget.open}
        onClose={() => {
          setModalError(null);
          submitTarget.close();
        }}
        onExited={submitTarget.clear}
        titleId="supplier-bill-submit-detail-modal-title"
        subtitle="Submit for 3-Way Match"
        code={submitBill?.bill_number}
        title={submitBill ? `Submit ${submitBill.bill_number}?` : "Submit Supplier Bill?"}
        errorMessage={modalError}
        submitting={submitting}
        confirmLabel="Submit for 3-Way Match"
        confirmVariant="cta"
        onConfirm={() => {
          void handleConfirmSubmit();
        }}
      >
        {submitBill ? (
          <p className="text-xs leading-relaxed text-muted">
            Submit bill <span className="font-mono font-semibold text-ink">{submitBill.bill_number}</span>{" "}
            for <span className="font-semibold text-ink">{submitBill.supplier_name ?? "Supplier"}</span>{" "}
            totaling <span className="font-mono font-semibold text-ink">{formatIdr(submitBill.total_amount)}</span>{" "}
            to Accounting for 3-way verification? Once submitted, draft line items can no longer be edited.
          </p>
        ) : null}
      </ErpSheetConfirmModal>

      <SupplierBillPrintModal
        open={printTarget.open}
        bill={printTarget.target}
        onClose={printTarget.close}
        onExited={printTarget.clear}
      />

      {bill ? (
        <SupplierApplyCreditModal
          open={credit.applyCreditOpen}
          supplierName={bill.supplier_name ?? "Supplier"}
          availableCredit={credit.availableCredit}
          sources={credit.creditSources}
          openBills={[]}
          fixedBill={{
            id: bill.id,
            bill_number: bill.bill_number,
            po_number: bill.po_number,
            status: bill.status,
            branch_id: bill.branch_id,
            branch_name: bill.branch_name,
            total_amount: bill.total_amount,
            remaining_balance: outstanding,
            due_date: bill.due_date,
          }}
          submitting={submitting}
          errorMessage={modalError}
          onClose={() => {
            setModalError(null);
            credit.setApplyCreditOpen(false);
          }}
          onApply={credit.handleApplyCredit}
        />
      ) : null}
    </>
  );
}
