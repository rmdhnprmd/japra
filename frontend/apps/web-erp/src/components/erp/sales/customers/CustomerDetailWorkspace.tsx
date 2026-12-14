"use client";

import { CreditCard, Pencil, RotateCcw, Trash2 } from "lucide-react";
import {
  CustomerCreditSection,
  CustomerDetailHistoryCard,
  CustomerDetailProfileCard,
  CustomerDetailSidebar,
} from "@/components/erp/sales/customers/CustomerDetailContent";
import { CustomerApplyCreditModal } from "@/components/erp/sales/customers/CustomerApplyCreditModal";
import { CustomerDeleteModal } from "@/components/erp/sales/customers/CustomerDeleteModal";
import { CustomerEditModal } from "@/components/erp/sales/customers/CustomerEditModal";
import { CustomerProposeLimitModal } from "@/components/erp/sales/customers/CustomerProposeLimitModal";
import { CustomerRefundModal } from "@/components/erp/sales/customers/CustomerRefundModal";
import { useCustomerDetail } from "@/components/erp/sales/customers/useCustomerDetail";
import { CustomerLocationBadge } from "@/components/erp/sales/shared/SalesCustomerPartyMeta";
import { ErpSplitFormCanvas } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpSplitDetailShell } from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";

export function CustomerDetailWorkspace({
  customerId,
}: {
  customerId: string;
}) {
  const vm = useCustomerDetail(customerId);
  const { customer, feedback } = vm;
  const isDeleted = Boolean(customer?.deleted_at);

  return (
    <>
      <ErpSplitDetailShell
        backHref="/sales/customers"
        backLabel="Back to Customers"
        icon="sales"
        title={customer ? customer.name : "Customer Details"}
        statusBadge={
          customer ? (
            <>
              <ErpStatusBadge tone="neutral">{customer.code}</ErpStatusBadge>
              <CustomerLocationBadge
                locationName={customer.location_name}
                tone="sky"
                shape="pill"
              />
              {isDeleted ? (
                <ErpStatusBadge tone="danger">Deleted</ErpStatusBadge>
              ) : null}
              {customer.credit_limit_change_status === "PENDING_APPROVAL" ? (
                <ErpStatusBadge tone="warning">Limit Pending Approval</ErpStatusBadge>
              ) : null}
            </>
          ) : undefined
        }
        subtitle={
          customer
            ? customer.contact_email ?? customer.phone_number ?? "B2B Customer Profile"
            : undefined
        }
        loading={vm.loading}
        notFound={vm.notFound}
        notFoundMessage="The requested customer could not be found."
        notice={feedback.notice}
        errorMessage={feedback.errorMessage ?? vm.modalError}
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        onRetry={() => void vm.reload()}
        headerActions={
          customer && vm.canMutate ? (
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
                  void vm.handleRestoreCustomer(customer.id);
                }}
              >
                <RotateCcw className="size-3.5" aria-hidden />
                <span>Restore Customer</span>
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
                    vm.deleteTarget.openWith(customer);
                  }}
                >
                  <Trash2 className="size-3.5" aria-hidden />
                  <span>Delete</span>
                </ErpButton>
                <ErpButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  rounded="lg"
                  disabled={vm.submitting}
                  className="gap-1.5"
                  onClick={() => {
                    vm.setModalError(null);
                    vm.limitTarget.openWith(customer);
                  }}
                >
                  <CreditCard className="size-3.5" aria-hidden />
                  <span>Propose Limit</span>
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
                    vm.editTarget.openWith(customer);
                  }}
                >
                  <Pencil className="size-3.5" aria-hidden />
                  <span>Edit Customer</span>
                </ErpButton>
              </>
            )
          ) : null
        }
        mainCanvas={
          customer ? (
            <ErpSplitFormCanvas>
              <CustomerDetailProfileCard customer={customer} />
              <CustomerCreditSection
                customer={customer}
                canManageCredit={vm.canManageCredit && !isDeleted}
                submitting={vm.submitting}
                onCancelRefund={vm.handleCancelRefund}
                onDownloadError={(msg) => feedback.setErrorMessage(msg)}
              />
              <CustomerDetailHistoryCard customer={customer} />
            </ErpSplitFormCanvas>
          ) : null
        }
        dossierRail={
          customer ? (
            <CustomerDetailSidebar
              customer={customer}
              canMutate={vm.canMutate && !isDeleted}
              canCreateInvoice={vm.canCreateInvoice && !isDeleted}
              canManageCredit={vm.canManageCredit && !isDeleted}
              onOpenApplyCredit={() => vm.setApplyCreditOpen(true)}
              onOpenRequestRefund={() => vm.setRefundOpen(true)}
            />
          ) : null
        }
      />

      <CustomerEditModal
        customer={vm.editTarget.target}
        open={vm.editTarget.open}
        submitting={vm.submitting}
        onClose={vm.editTarget.close}
        onExited={vm.editTarget.clear}
        onSave={vm.handleUpdateProfile}
      />

      <CustomerProposeLimitModal
        customer={vm.limitTarget.target}
        open={vm.limitTarget.open}
        submitting={vm.submitting}
        onClose={vm.limitTarget.close}
        onExited={vm.limitTarget.clear}
        onSave={vm.handleProposeLimit}
      />

      <CustomerDeleteModal
        customer={vm.deleteTarget.target}
        open={vm.deleteTarget.open}
        submitting={vm.submitting}
        errorMessage={feedback.errorMessage ?? vm.modalError}
        onClose={vm.deleteTarget.close}
        onExited={vm.deleteTarget.clear}
        onConfirm={vm.handleDeleteCustomer}
      />

      {customer ? (
        <>
          <CustomerApplyCreditModal
            open={vm.applyCreditOpen}
            customerName={customer.name}
            availableCredit={
              customer.credit_ledger?.available_credit_balance ??
              customer.customer_credit_balance ??
              0
            }
            sources={customer.credit_ledger?.sources}
            openInvoices={customer.credit_ledger?.open_invoices ?? []}
            submitting={vm.submitting}
            onClose={() => vm.setApplyCreditOpen(false)}
            onApply={vm.handleApplyCredit}
          />

          <CustomerRefundModal
            open={vm.refundOpen}
            customerId={customer.id}
            customerName={customer.name}
            branchScopeId={vm.branchParam}
            availableCredit={
              customer.credit_ledger?.available_credit_balance ??
              customer.customer_credit_balance ??
              0
            }
            sources={customer.credit_ledger?.sources ?? []}
            submitting={vm.submitting}
            onClose={() => vm.setRefundOpen(false)}
            onSubmit={vm.handleRequestRefund}
          />
        </>
      ) : null}
    </>
  );
}
