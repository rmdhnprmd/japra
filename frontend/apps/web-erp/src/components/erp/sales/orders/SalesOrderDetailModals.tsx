"use client";

import { ErpConfirmModal } from "@/components/erp/shared/overlays/ErpConfirmModal";
import { formatIdr } from "@/lib/workspace/formatters";
import { SalesOrderEditModal } from "./SalesOrderEditModal";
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
