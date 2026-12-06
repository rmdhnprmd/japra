"use client";

import {
  buildSalesOrderCancelSummary,
  SalesDraftCancelModal,
} from "@/components/erp/sales/shared/SalesDraftCancelModal";
import { ErpConfirmModal } from "@/components/erp/shared/overlays/ErpConfirmModal";
import { formatIdr } from "@/lib/workspace/formatters";
import { SalesOrderEditModal } from "./SalesOrderEditModal";
import { SalesOrderPrintModal } from "./SalesOrderPrintModal";
import type { useSalesOrderDetail } from "./useSalesOrderDetail";

type SalesOrderDetailState = ReturnType<typeof useSalesOrderDetail>;

export function SalesOrderDetailModals({ vm }: { vm: SalesOrderDetailState }) {
  return (
    <>
      <SalesOrderEditModal
        open={vm.editTarget.open}
        order={vm.editTarget.target}
        submitting={vm.submitting}
        errorMessage={vm.modalError}
        onClose={vm.editTarget.close}
        onExited={vm.editTarget.clear}
        onSave={vm.handleUpdateDraft}
      />

      <SalesDraftCancelModal
        open={vm.cancelTarget.open}
        summary={buildSalesOrderCancelSummary(vm.cancelTarget.target)}
        submitting={vm.submitting}
        errorMessage={vm.modalError}
        onClose={() => {
          vm.setModalError(null);
          vm.cancelTarget.close();
        }}
        onExited={vm.cancelTarget.clear}
        onConfirm={vm.handleCancelDraft}
      />

      <SalesOrderPrintModal
        open={vm.printTarget.open}
        order={vm.printTarget.target}
        onClose={vm.printTarget.close}
        onExited={vm.printTarget.clear}
      />

      <ErpConfirmModal
        open={vm.submitTarget.open}
        ariaLabel="Submit Sales Order"
        eyebrow="Sales Order Submission"
        eyebrowTone="accent"
        title="Submit Sales Order"
        confirmLabel="Submit Order"
        confirmTone="accent"
        errorMessage={vm.modalError}
        submitting={vm.submitting}
        onConfirm={() => void vm.handleConfirmSubmit()}
        onClose={vm.submitTarget.close}
        onExited={vm.submitTarget.clear}
      >
        <p className="text-xs text-muted">
          {vm.submitTarget.target
            ? `Submit ${vm.submitTarget.target.so_number} (${formatIdr(vm.submitTarget.target.total_amount)})? Orders with special discounts or credit overrides will route to approval.`
            : ""}
        </p>
      </ErpConfirmModal>
    </>
  );
}
