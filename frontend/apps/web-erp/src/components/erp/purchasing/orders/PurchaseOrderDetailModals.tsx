"use client";

import { ErpSheetConfirmModal } from "@/components/erp/shared/overlays/ErpSheetModal";
import { formatIdr } from "@/lib/workspace/formatters";
import { PurchaseOrderCancelModal } from "./PurchaseOrderCancelModal";
import { PurchaseOrderCloseConfirmModal } from "./PurchaseOrderCloseConfirmModal";
import { PurchaseOrderEditModal } from "./PurchaseOrderEditModal";
import { PurchaseOrderEmailModal } from "./PurchaseOrderEmailModal";
import { PurchaseOrderPrintModal } from "./PurchaseOrderPrintModal";
import { PurchaseOrderWhatsappModal } from "./PurchaseOrderWhatsappModal";
import type { usePurchaseOrderDetail } from "./usePurchaseOrderDetail";

type PoDetailState = ReturnType<typeof usePurchaseOrderDetail>;

export function PurchaseOrderDetailModals({ state }: { state: PoDetailState }) {
  const {
    submitting,
    modalError,
    setModalError,
    suppliers,
    products,
    tenantName,
    editTarget,
    cancelTarget,
    closeTarget,
    submitTarget,
    printTarget,
    emailTarget,
    whatsappTarget,
    handleUpdate,
    handleCancel,
    handleClose,
    handleConfirmSubmit,
    handleSendEmail,
    handleCreateWhatsappLink,
  } = state;

  const submitPo = submitTarget.target;

  return (
    <>
      <PurchaseOrderEditModal
        open={editTarget.open}
        order={editTarget.target}
        suppliers={suppliers}
        products={products}
        submitting={submitting}
        errorMessage={modalError}
        onClose={() => {
          setModalError(null);
          editTarget.close();
        }}
        onExited={editTarget.clear}
        onSubmit={handleUpdate}
      />

      <PurchaseOrderCancelModal
        open={cancelTarget.open}
        order={cancelTarget.target}
        submitting={submitting}
        errorMessage={modalError}
        onClose={() => {
          setModalError(null);
          cancelTarget.close();
        }}
        onExited={cancelTarget.clear}
        onConfirm={handleCancel}
      />

      <PurchaseOrderCloseConfirmModal
        open={closeTarget.open}
        order={closeTarget.target}
        submitting={submitting}
        errorMessage={modalError}
        onClose={() => {
          setModalError(null);
          closeTarget.close();
        }}
        onExited={closeTarget.clear}
        onConfirm={handleClose}
      />

      <ErpSheetConfirmModal
        open={submitTarget.open}
        onClose={() => {
          setModalError(null);
          submitTarget.close();
        }}
        onExited={submitTarget.clear}
        titleId="purchase-order-submit-modal-title"
        subtitle="Submit for Approval"
        code={submitPo?.po_number}
        title={submitPo ? `Submit ${submitPo.po_number}?` : "Submit Purchase Order?"}
        errorMessage={modalError}
        submitting={submitting}
        confirmLabel="Submit for Approval"
        confirmVariant="cta"
        onConfirm={() => {
          void handleConfirmSubmit();
        }}
      >
        <div className="space-y-3 text-xs">
          <p className="leading-relaxed text-muted">
            Submitting this draft will lock further edits and route it to the Approval Inbox for
            branch approval.
          </p>
          {submitPo ? (
            <div className="rounded-xl border border-line bg-surface-2/60 p-3">
              <p className="font-semibold text-ink">{submitPo.po_number}</p>
              <p className="mt-0.5 text-muted">
                {submitPo.supplier_name ?? "Supplier"} · {formatIdr(submitPo.total_amount)}
              </p>
            </div>
          ) : null}
        </div>
      </ErpSheetConfirmModal>

      <PurchaseOrderPrintModal
        open={printTarget.open}
        order={printTarget.target}
        tenantName={tenantName}
        onClose={printTarget.close}
        onExited={printTarget.clear}
      />

      <PurchaseOrderEmailModal
        open={emailTarget.open}
        order={emailTarget.target}
        tenantName={tenantName}
        submitting={submitting}
        errorMessage={modalError}
        onClose={() => {
          setModalError(null);
          emailTarget.close();
        }}
        onExited={emailTarget.clear}
        onSend={handleSendEmail}
      />

      <PurchaseOrderWhatsappModal
        open={whatsappTarget.open}
        order={whatsappTarget.target}
        submitting={submitting}
        errorMessage={modalError}
        onClose={() => {
          setModalError(null);
          whatsappTarget.close();
        }}
        onExited={whatsappTarget.clear}
        onGenerateLink={handleCreateWhatsappLink}
      />
    </>
  );
}
