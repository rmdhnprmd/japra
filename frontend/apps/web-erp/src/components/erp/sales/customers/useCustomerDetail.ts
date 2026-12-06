"use client";

import type { CustomerDetailDto } from "@japra/api-contract";
import { useRouter } from "next/navigation";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import type { UpdateCustomerProfilePayload } from "@/components/erp/sales/customers/CustomerEditModal";
import { useErpDocumentDetail } from "@/components/erp/shared/documents/useErpDocumentDetail";
import { useOverlayTarget } from "@/components/erp/shared/overlays/ErpOverlay";
import {
  canOperationalMutate,
  resolveBranchParam,
} from "@/components/erp/shared/utils/erpPermissions";
import {
  deleteCustomer,
  fetchCustomerDetail,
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

  const canMutate = canOperationalMutate(detail.context, "sales.create_order");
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

  return {
    ...detail,
    customer,
    canMutate,
    editTarget,
    limitTarget,
    deleteTarget,
    handleUpdateProfile,
    handleProposeLimit,
    handleDeleteCustomer,
  };
}
