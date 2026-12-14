"use client";

import { PurchaseOrderCancelModal } from "./PurchaseOrderCancelModal";
import { PurchaseOrderCloseConfirmModal } from "./PurchaseOrderCloseConfirmModal";
import { PurchaseOrderEditModal } from "./PurchaseOrderEditModal";
import { PurchaseOrderEmailModal } from "./PurchaseOrderEmailModal";
import { PurchaseOrderPrintModal } from "./PurchaseOrderPrintModal";
import { PurchaseOrderWhatsappModal } from "./PurchaseOrderWhatsappModal";
import type { usePurchaseOrdersWorkspace } from "./usePurchaseOrdersWorkspace";

export function PurchaseOrderWorkspaceModals({
  ws,
}: {
  ws: ReturnType<typeof usePurchaseOrdersWorkspace>;
}) {
  return (
    <>
      <PurchaseOrderEditModal
        open={ws.editTarget.open}
        order={ws.editTarget.target}
        suppliers={ws.suppliers}
        products={ws.products}
        submitting={ws.submitting}
        errorMessage={ws.modalError}
        onClose={() => {
          ws.setModalError(null);
          ws.editTarget.close();
        }}
        onExited={ws.editTarget.clear}
        onSubmit={ws.handleUpdate}
      />

      <PurchaseOrderCancelModal
        open={ws.cancelTarget.open}
        order={ws.cancelTarget.target}
        submitting={ws.submitting}
        errorMessage={ws.modalError}
        onClose={() => {
          ws.setModalError(null);
          ws.cancelTarget.close();
        }}
        onExited={ws.cancelTarget.clear}
        onConfirm={ws.handleCancel}
      />

      <PurchaseOrderCloseConfirmModal
        open={ws.closeTarget.open}
        order={ws.closeTarget.target}
        submitting={ws.submitting}
        errorMessage={ws.modalError}
        onClose={() => {
          ws.setModalError(null);
          ws.closeTarget.close();
        }}
        onExited={ws.closeTarget.clear}
        onConfirm={ws.handleClose}
      />

      <PurchaseOrderPrintModal
        open={ws.printTarget.open}
        order={ws.printTarget.target}
        tenantName={ws.tenantName}
        onClose={ws.printTarget.close}
        onExited={ws.printTarget.clear}
      />

      <PurchaseOrderEmailModal
        open={ws.emailTarget.open}
        order={ws.emailTarget.target}
        tenantName={ws.tenantName}
        submitting={ws.submitting}
        errorMessage={ws.modalError}
        onClose={() => {
          ws.setModalError(null);
          ws.emailTarget.close();
        }}
        onExited={ws.emailTarget.clear}
        onSend={ws.handleSendEmail}
      />

      <PurchaseOrderWhatsappModal
        open={ws.whatsappTarget.open}
        order={ws.whatsappTarget.target}
        submitting={ws.submitting}
        errorMessage={ws.modalError}
        onClose={() => {
          ws.setModalError(null);
          ws.whatsappTarget.close();
        }}
        onExited={ws.whatsappTarget.clear}
        onGenerateLink={ws.handleCreateWhatsappLink}
      />
    </>
  );
}

