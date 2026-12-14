"use client";

import type { CustomerDetailDto } from "@japra/api-contract";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import type { UpdateCustomerProfilePayload } from "@/components/erp/sales/customers/CustomerEditModal";
import { useErpDocumentDetail } from "@/components/erp/shared/documents/useErpDocumentDetail";
import { useOverlayTarget } from "@/components/erp/shared/overlays/ErpOverlay";
import {
  canOperationalMutate,
  resolveBranchParam,
} from "@/components/erp/shared/utils/erpPermissions";
import {
  applyCustomerCreditToInvoice,
  cancelCustomerRefund,
  deleteCustomer,
  fetchCustomerDetail,
  requestCustomerRefund,
  restoreCustomer,
  updateCustomer,
} from "@/lib/workspace/workspaceClient";

export function useCustomerDetail(customerId: string) {
  const router = useRouter();
  const { selectedScope } = useWorkspaceContext();
  const branchParam = resolveBranchParam(selectedScope);

  const detail = useErpDocumentDetail<CustomerDetailDto>({
    documentId: customerId,
    fetcher: fetchCustomerDetail,
    errorFallback: "Failed to load customer details.",
  });

  const editTarget = useOverlayTarget<CustomerDetailDto>();
  const limitTarget = useOverlayTarget<CustomerDetailDto>();
  const deleteTarget = useOverlayTarget<CustomerDetailDto>();
  const [applyCreditOpen, setApplyCreditOpen] = useState(false);
  const [refundOpen, setRefundOpen] = useState(false);

  const canMutate = canOperationalMutate(detail.context, "sales.create_order");
  const canCreateInvoice = canOperationalMutate(detail.context, "sales.create_invoice");
  const canManageCredit = canOperationalMutate(
    detail.context,
    "sales.verify_ar",
    "finance.pay_disbursement",
  );
  const customer = detail.data;

  async function handleUpdateProfile(
    targetId: string,
    payload: UpdateCustomerProfilePayload,
  ): Promise<boolean> {
    return detail.runMutation(
      () =>
        updateCustomer(targetId, {
          branch_id: branchParam,
          ...payload,
        }),
      {
        errorFallback: "Failed to update customer profile.",
        successNotice: "Customer profile updated.",
        onSuccess: async () => {
          editTarget.close();
          await detail.reload();
        },
      },
    );
  }

  async function handleProposeLimit(
    targetId: string,
    creditLimit: number,
  ): Promise<boolean> {
    return detail.runMutation(
      () =>
        updateCustomer(targetId, {
          branch_id: branchParam,
          credit_limit: creditLimit,
        }),
      {
        errorFallback: "Failed to propose credit limit change.",
        successNotice: "Credit Limit change routed to Approval Inbox.",
        onSuccess: async () => {
          limitTarget.close();
          await detail.reload();
        },
      },
    );
  }

  async function handleDeleteCustomer(targetId: string): Promise<boolean> {
    return detail.runMutation(() => deleteCustomer(targetId, branchParam), {
      errorFallback: "Failed to delete customer.",
      successNotice: "Customer deleted.",
      onSuccess: async () => {
        deleteTarget.close();
        router.push("/sales/customers");
      },
    });
  }

  async function handleRestoreCustomer(targetId: string): Promise<boolean> {
    return detail.runMutation(() => restoreCustomer(targetId, branchParam), {
      errorFallback: "Failed to restore customer.",
      successNotice: "Customer restored to active directory.",
      onSuccess: async () => {
        await detail.reload();
      },
    });
  }

  async function handleApplyCredit(payload: {
    invoiceId: string;
    branchId?: string;
    amount: number;
    applicationDate?: string;
    notes?: string;
  }): Promise<boolean> {
    return detail.runMutation(
      () =>
        applyCustomerCreditToInvoice(payload.invoiceId, {
          branch_id: payload.branchId ?? branchParam,
          amount: payload.amount,
          application_date: payload.applicationDate,
          notes: payload.notes,
        }),
      {
        errorFallback: "Failed to apply customer credit to invoice.",
        successNotice: "Customer credit (2115) applied to Sales Invoice.",
        onSuccess: async () => {
          setApplyCreditOpen(false);
          await detail.reload();
        },
      },
    );
  }

  async function handleRequestRefund(payload: {
    customerId: string;
    branchId: string;
    cashBankAccountId: string;
    amount: number;
    refundDate?: string;
    transferReference?: string;
    reason: string;
    notes?: string;
    paymentProof?: File | null;
  }): Promise<boolean> {
    return detail.runMutation(
      () =>
        requestCustomerRefund(payload.customerId, {
          branch_id: payload.branchId,
          cash_bank_account_id: payload.cashBankAccountId,
          amount: payload.amount,
          refund_date: payload.refundDate,
          transfer_reference: payload.transferReference,
          reason: payload.reason,
          notes: payload.notes,
          payment_proof: payload.paymentProof,
        }),
      {
        errorFallback: "Failed to submit customer refund request.",
        successNotice: "Customer refund request submitted to Approval Inbox.",
        onSuccess: async () => {
          setRefundOpen(false);
          await detail.reload();
        },
      },
    );
  }

  async function handleCancelRefund(refundId: string): Promise<void> {
    if (!customer) return;
    await detail.runMutation(
      () => cancelCustomerRefund(customer.id, refundId, branchParam),
      {
        errorFallback: "Failed to cancel pending customer refund.",
        successNotice: "Pending customer refund cancelled and 2115 reservation released.",
        onSuccess: async () => {
          await detail.reload();
        },
      },
    );
  }

  return {
    ...detail,
    customer,
    branchParam,
    canMutate,
    canCreateInvoice,
    canManageCredit,
    editTarget,
    limitTarget,
    deleteTarget,
    applyCreditOpen,
    setApplyCreditOpen,
    refundOpen,
    setRefundOpen,
    handleUpdateProfile,
    handleProposeLimit,
    handleDeleteCustomer,
    handleRestoreCustomer,
    handleApplyCredit,
    handleRequestRefund,
    handleCancelRefund,
  };
}
