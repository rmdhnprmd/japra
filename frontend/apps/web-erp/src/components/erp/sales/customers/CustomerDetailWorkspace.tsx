"use client";

import { CreditCard, Pencil, Trash2 } from "lucide-react";
import {
  CustomerDetailHistoryCard,
  CustomerDetailProfileCard,
  CustomerDetailSidebar,
} from "@/components/erp/sales/customers/CustomerDetailContent";
import { CustomerDeleteModal } from "@/components/erp/sales/customers/CustomerDeleteModal";
import { CustomerEditModal } from "@/components/erp/sales/customers/CustomerEditModal";
import { CustomerProposeLimitModal } from "@/components/erp/sales/customers/CustomerProposeLimitModal";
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
          ) : null
        }
        mainCanvas={
          customer ? (
            <ErpSplitFormCanvas>
              <CustomerDetailProfileCard customer={customer} />
              <CustomerDetailHistoryCard customer={customer} />
            </ErpSplitFormCanvas>
          ) : null
        }
        dossierRail={
          customer ? (
            <CustomerDetailSidebar customer={customer} canMutate={vm.canMutate} />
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
    </>
  );
}
