"use client";

import { ErpConfirmModal } from "@/components/erp/shared/overlays/ErpConfirmModal";
import { formatIdr } from "@/lib/workspace/formatters";
import { SupplierBillCancelModal } from "./SupplierBillCancelModal";
import { SupplierBillEditModal } from "./SupplierBillEditModal";
import type { useSupplierBillDetail } from "./useSupplierBillDetail";

type BillDetailState = ReturnType<typeof useSupplierBillDetail>;

export function SupplierBillDetailModals({ state }: { state: BillDetailState }) {
  const {
    submitting,
    modalError,
    setModalError,
    suppliers,
    orders,
    editTarget,
    cancelTarget,
    submitTarget,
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

      <ErpConfirmModal
        open={submitTarget.open}
        onClose={() => {
          setModalError(null);
          submitTarget.close();
        }}
        onExited={submitTarget.clear}
        ariaLabel="Confirm Supplier Bill submission"
        eyebrow="Submit for 3-Way Match"
        eyebrowTone="accent"
        title={submitBill ? `Submit ${submitBill.bill_number}?` : "Submit Supplier Bill?"}
        errorMessage={modalError}
        submitting={submitting}
        confirmLabel="Submit for 3-Way Match"
        confirmTone="cta"
        onConfirm={() => {
          void handleConfirmSubmit();
        }}
      >
        {submitBill ? (
          <p>
            Submit bill <span className="font-mono font-semibold text-ink">{submitBill.bill_number}</span>{" "}
            for <span className="font-semibold text-ink">{submitBill.supplier_name ?? "Supplier"}</span>{" "}
            totaling <span className="font-mono font-semibold text-ink">{formatIdr(submitBill.total_amount)}</span>{" "}
            to Accounting for 3-way verification? Once submitted, draft line items can no longer be edited.
          </p>
        ) : null}
      </ErpConfirmModal>
    </>
  );
}
