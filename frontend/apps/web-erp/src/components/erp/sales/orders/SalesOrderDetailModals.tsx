"use client";

import { formatIdr } from "@japra/shared";
import { AlertTriangle } from "lucide-react";
import type { RefObject } from "react";
import {
  buildSalesOrderCancelSummary,
  SalesDraftCancelModal,
} from "@/components/erp/sales/shared/SalesDraftCancelModal";
import { ErpCheckboxField } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpConfirmModal } from "@/components/erp/shared/overlays/ErpConfirmModal";
import { ErpGovernanceNote } from "@/components/erp/shared/ui/ErpGovernanceNote";
import { SalesOrderEditModal } from "./SalesOrderEditModal";
import { SalesOrderPrintModal } from "./SalesOrderPrintModal";
import type { useSalesOrderDetail } from "./useSalesOrderDetail";

type SalesOrderDetailState = ReturnType<typeof useSalesOrderDetail>;

export function SalesOrderDetailModals({
  vm,
  actionsTriggerRef,
}: {
  vm: SalesOrderDetailState;
  actionsTriggerRef?: RefObject<HTMLElement | null>;
}) {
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
        returnFocusRef={actionsTriggerRef}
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
        returnFocusRef={actionsTriggerRef}
      />

      <SalesOrderPrintModal
        open={vm.printTarget.open}
        order={vm.printTarget.target}
        onClose={vm.printTarget.close}
        onExited={vm.printTarget.clear}
        returnFocusRef={actionsTriggerRef}
      />

      <ErpConfirmModal
        open={vm.submitTarget.open}
        ariaLabel={
          vm.creditOverrideRequired ? "Escalate Credit Override" : "Submit Sales Order"
        }
        eyebrow="Sales Order Submission"
        eyebrowTone={
          vm.creditOverrideRequired || vm.escalateCreditOverride ? "danger" : "accent"
        }
        title={
          vm.creditOverrideRequired ? "Escalate Credit Override" : "Submit Sales Order"
        }
        confirmLabel={
          vm.submitting
            ? "Submitting..."
            : vm.creditOverrideRequired || vm.escalateCreditOverride
              ? "Escalate Credit Override"
              : "Submit Order"
        }
        confirmTone={
          vm.creditOverrideRequired || vm.escalateCreditOverride ? "danger" : "accent"
        }
        errorMessage={vm.modalError}
        submitting={vm.submitting}
        onConfirm={() => void vm.handleConfirmSubmit()}
        onClose={vm.closeSubmitModal}
        onExited={vm.submitTarget.clear}
      >
        <div className="space-y-3">
          <p className="text-xs text-muted">
            {vm.submitTarget.target
              ? `Submit ${vm.submitTarget.target.so_number} (${formatIdr(vm.submitTarget.target.total_amount)})? Orders with special discounts or credit overrides will route to approval.`
              : ""}
          </p>

          {vm.creditOverrideRequired ? (
            <ErpGovernanceNote
              icon={AlertTriangle}
              tone="warning"
              title="Credit Override Escalation Ready"
            >
              Customer available credit is exceeded. Confirm below to submit this order with a
              Credit Override escalation to approval.
            </ErpGovernanceNote>
          ) : null}

          {vm.submitTarget.target?.payment_terms_type === "CREDIT" ? (
            <div className="rounded-xl border border-line bg-bg/60 p-3">
              <ErpCheckboxField
                id="so-detail-escalate-override"
                checked={vm.escalateCreditOverride}
                disabled={vm.submitting}
                onChange={(e) => vm.setEscalateCreditOverride(e.target.checked)}
                label="Escalate Credit Override"
                labelClassName="cursor-pointer text-xs font-medium text-ink select-none"
              />
              <p className="mt-1 pl-6 text-[11px] text-muted">
                Route this Credit order for management approval even if customer credit limit is
                exceeded.
              </p>
            </div>
          ) : null}
        </div>
      </ErpConfirmModal>
    </>
  );
}
