"use client";

import type { CustomerDto } from "@japra/api-contract";
import type { UpdateCustomerProfilePayload } from "@/components/erp/sales/customers/CustomerEditModal";
import type { useErpWorkspaceWithRedirect } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import {
  deleteCustomer,
  restoreCustomer,
  updateCustomer,
} from "@/lib/workspace/workspaceClient";

type WorkspaceBootstrap = ReturnType<typeof useErpWorkspaceWithRedirect>;

interface DeleteTargetHandle {
  target: CustomerDto | null;
  openWith: (item: CustomerDto) => void;
  close: () => void;
}

interface UseCustomerWorkspaceMutationsArgs {
  branchParam: string | undefined;
  feedback: WorkspaceBootstrap["feedback"];
  runMutation: WorkspaceBootstrap["runMutation"];
  clearRedirectBanner: () => void;
  reload: () => Promise<void>;
  deleteTarget: DeleteTargetHandle;
}

export function useCustomerWorkspaceMutations({
  branchParam,
  feedback,
  runMutation,
  clearRedirectBanner,
  reload,
  deleteTarget,
}: UseCustomerWorkspaceMutationsArgs) {
  async function handleProposeLimit(customerId: string, creditLimit: number) {
    clearRedirectBanner();
    return runMutation(
      () =>
        updateCustomer(customerId, {
          branch_id: branchParam,
          credit_limit: creditLimit,
        }),
      {
        errorFallback: "Failed to propose credit limit change.",
        successNotice: "Credit Limit change routed to Approval Inbox.",
        onSuccess: reload,
      },
    );
  }

  async function handleUpdateProfile(
    customerId: string,
    payload: UpdateCustomerProfilePayload,
  ) {
    clearRedirectBanner();
    return runMutation(
      () =>
        updateCustomer(customerId, {
          branch_id: branchParam,
          ...payload,
        }),
      {
        errorFallback: "Failed to update customer profile.",
        successNotice: "Customer profile updated.",
        onSuccess: reload,
      },
    );
  }

  async function handleDeleteCustomer(customerId: string): Promise<boolean> {
    clearRedirectBanner();
    const customerCode = deleteTarget.target?.code ?? "";
    return runMutation(() => deleteCustomer(customerId, branchParam), {
      errorFallback: "Failed to delete customer.",
      successNotice: `Customer ${customerCode} deleted.`,
      onSuccess: async () => {
        deleteTarget.close();
        await reload();
      },
    });
  }

  async function handleRestoreCustomer(customer: CustomerDto): Promise<boolean> {
    feedback.clearFeedback();
    clearRedirectBanner();
    return runMutation(() => restoreCustomer(customer.id, branchParam), {
      errorFallback: "Failed to restore customer.",
      successNotice: `Customer ${customer.code} restored.`,
      onSuccess: reload,
    });
  }

  function openDeleteCustomer(customer: CustomerDto) {
    feedback.clearFeedback();
    clearRedirectBanner();
    deleteTarget.openWith(customer);
  }

  return {
    handleProposeLimit,
    handleUpdateProfile,
    handleDeleteCustomer,
    handleRestoreCustomer,
    openDeleteCustomer,
  };
}
