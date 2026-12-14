"use client";

import { Pencil, RotateCcw, Trash2 } from "lucide-react";
import { SupplierApplyCreditModal } from "@/components/erp/purchasing/suppliers/SupplierApplyCreditModal";
import { SupplierCreditSection } from "@/components/erp/purchasing/suppliers/SupplierCreditSection";
import {
  SupplierDetailHistoryCard,
  SupplierDetailProfileCard,
  SupplierDetailSidebar,
} from "@/components/erp/purchasing/suppliers/SupplierDetailContent";
import { SupplierDeleteModal } from "@/components/erp/purchasing/suppliers/SupplierDeleteModal";
import { SupplierEditModal } from "@/components/erp/purchasing/suppliers/SupplierEditModal";
import { useSupplierDetail } from "@/components/erp/purchasing/suppliers/useSupplierDetail";
import { ErpSplitFormCanvas } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpSplitDetailShell } from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";

export function SupplierDetailWorkspace({
  supplierId,
}: {
  supplierId: string;
}) {
  const vm = useSupplierDetail(supplierId);
  const { supplier, feedback } = vm;
  const isDeleted = Boolean(supplier?.deleted_at);

  return (
    <>
      <ErpSplitDetailShell
        backHref="/purchasing/suppliers"
        backLabel="Back to Suppliers"
        icon="purchasing"
        title={supplier ? supplier.name : "Supplier Details"}
        statusBadge={
          supplier ? (
            <>
              <ErpStatusBadge tone="neutral">{supplier.code}</ErpStatusBadge>
              {isDeleted ? (
                <ErpStatusBadge tone="danger">Deleted</ErpStatusBadge>
              ) : null}
              {supplier.bank_change_status === "PENDING_APPROVAL" ? (
                <ErpStatusBadge tone="warning">Bank Change Pending Approval</ErpStatusBadge>
              ) : null}
            </>
          ) : undefined
        }
        subtitle={
          supplier
            ? supplier.pic_name
              ? `PIC: ${supplier.pic_name}`
              : (supplier.contact_email ?? supplier.phone_number ?? "Supplier Profile")
            : undefined
        }
        loading={vm.loading}
        notFound={vm.notFound}
        notFoundMessage="The requested supplier could not be found."
        notice={feedback.notice}
        errorMessage={feedback.errorMessage ?? vm.modalError}
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        onRetry={() => void vm.reload()}
        headerActions={
          supplier && vm.canMutate ? (
            isDeleted ? (
              <ErpButton
                type="button"
                variant="primary"
                size="sm"
                rounded="lg"
                disabled={vm.submitting}
                className="gap-1.5"
                onClick={() => {
                  feedback.clearFeedback();
                  vm.setModalError(null);
                  void vm.handleRestoreSupplier(supplier.id);
                }}
              >
                <RotateCcw className="size-3.5" aria-hidden />
                <span>Restore Supplier</span>
              </ErpButton>
            ) : (
              <>
                <ErpButton
                  type="button"
                  variant="danger"
                  size="sm"
                  rounded="lg"
                  disabled={vm.submitting}
                  className="gap-1.5"
                  onClick={() => {
                    feedback.clearFeedback();
                    vm.setModalError(null);
                    vm.deleteTarget.openWith(supplier);
                  }}
                >
                  <Trash2 className="size-3.5" aria-hidden />
                  <span>Delete</span>
                </ErpButton>
                <ErpButton
                  type="button"
                  variant="primary"
                  size="sm"
                  rounded="lg"
                  disabled={vm.submitting}
                  className="gap-1.5"
                  onClick={() => {
                    vm.setModalError(null);
                    vm.editTarget.openWith(supplier);
                  }}
                >
                  <Pencil className="size-3.5" aria-hidden />
                  <span>Edit Supplier</span>
                </ErpButton>
              </>
            )
          ) : null
        }
        mainCanvas={
          supplier ? (
            <ErpSplitFormCanvas>
              <SupplierDetailProfileCard supplier={supplier} />
              <SupplierCreditSection
                supplierId={supplier.id}
                ledger={vm.creditLedger}
                canApplyCredit={vm.canApplyCredit && !isDeleted}
                onOpenApplyModal={() => {
                  vm.setModalError(null);
                  vm.setApplyCreditOpen(true);
                }}
              />
              <SupplierDetailHistoryCard supplier={supplier} />
            </ErpSplitFormCanvas>
          ) : null
        }
        dossierRail={
          supplier ? (
            <SupplierDetailSidebar
              supplier={supplier}
              canMutate={vm.canMutate && !isDeleted}
              canApplyCredit={vm.canApplyCredit && !isDeleted}
            />
          ) : null
        }
      />

      <SupplierEditModal
        supplier={vm.editTarget.target}
        open={vm.editTarget.open}
        submitting={vm.submitting}
        errorMessage={feedback.errorMessage ?? vm.modalError}
        onClose={vm.editTarget.close}
        onExited={vm.editTarget.clear}
        onSubmit={vm.handleUpdateSupplier}
      />

      <SupplierDeleteModal
        supplier={vm.deleteTarget.target}
        open={vm.deleteTarget.open}
        submitting={vm.submitting}
        errorMessage={feedback.errorMessage ?? vm.modalError}
        onClose={vm.deleteTarget.close}
        onExited={vm.deleteTarget.clear}
        onConfirm={vm.handleDeleteSupplier}
      />

      {supplier && vm.creditLedger ? (
        <SupplierApplyCreditModal
          open={vm.applyCreditOpen}
          supplierName={supplier.name}
          availableCredit={vm.creditLedger.available_credit_balance}
          sources={vm.creditLedger.sources}
          openBills={vm.creditLedger.open_bills}
          submitting={vm.submitting}
          errorMessage={vm.modalError}
          onClose={() => {
            vm.setModalError(null);
            vm.setApplyCreditOpen(false);
          }}
          onApply={vm.handleApplyCredit}
        />
      ) : null}
    </>
  );
}
