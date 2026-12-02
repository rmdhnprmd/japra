"use client";

import type { CustomerDto } from "@japra/api-contract";
import { useCallback, useState } from "react";
import {
  CustomerEditModal,
  type UpdateCustomerProfilePayload,
} from "@/components/erp/sales/customers/CustomerEditModal";
import { CustomersTable } from "@/components/erp/sales/customers/CustomersTable";
import { SalesSubNav } from "@/components/erp/sales/SalesSubNav";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useDebouncedValue } from "@/components/erp/shared/hooks/useDebouncedValue";
import { createCreatedRedirectBannerBuilder } from "@/components/erp/shared/hooks/useErpRedirectBanner";
import { useErpWorkspaceWithRedirect } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import { fetchCustomers, updateCustomer } from "@/lib/workspace/workspaceClient";

const REDIRECT_PARAM_KEYS = ["created"] as const;
const resolveCleanHref = () => "/sales/customers";
const buildRedirectBanner = createCreatedRedirectBannerBuilder(
  (created) => `Customer ${created} registered and added to directory.`,
);

function CustomersWorkspaceContent() {
  const {
    context,
    branchParam,
    feedback,
    submitting,
    runMutation,
    redirectBanner,
    clearRedirectBanner,
  } = useErpWorkspaceWithRedirect({
    redirect: {
      buildBanner: buildRedirectBanner,
      keysToStrip: REDIRECT_PARAM_KEYS,
      resolveCleanHref,
    },
  });
  const { handleApiError } = feedback;

  const [customers, setCustomers] = useState<CustomerDto[]>([]);
  const [search, setSearch] = useState("");
  const [editingCustomer, setEditingCustomer] = useState<CustomerDto | null>(null);
  const debouncedSearch = useDebouncedValue(search, 300);

  const canMutate = canOperationalMutate(context, "sales.create_order");

  const loadData = useCallback(
    async (isCurrent: () => boolean) => {
      const res = await fetchCustomers(debouncedSearch.trim() || undefined);
      if (!isCurrent()) return;
      if (res.ok && res.data) setCustomers(res.data.data);
      else handleApiError(res.data, "Failed to load customers.");
    },
    [debouncedSearch, handleApiError],
  );

  const { loading, reload } = useErpAsyncLoad(loadData);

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
        onSuccess: async () => {
          await reload();
        },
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
        onSuccess: async () => {
          await reload();
        },
      },
    );
  }

  return (
    <ErpListWorkspaceShell
      title="B2B Customers & Credit Exposure"
      description="Manage customer master records, NPWP, payment terms, and Approval-gated credit limits."
      search={{
        id: "customer-search",
        name: "customer_search",
        ariaLabel: "Filter customers by code or name",
        value: search,
        onChange: setSearch,
        placeholder: "Filter code / name...",
        containerClassName: "sm:w-60",
      }}
      createAction={{
        href: "/sales/customers/create",
        label: "Add Customer",
        visible: canMutate,
      }}
      subNav={<SalesSubNav />}
      feedback={feedback}
      redirectBanner={redirectBanner}
      loading={loading}
      loadingMessage="Loading customers..."
    >
      <CustomersTable
        customers={customers}
        canMutate={canMutate}
        isFiltered={Boolean(debouncedSearch.trim())}
        submitting={submitting}
        onProposeLimit={handleProposeLimit}
        onEditCustomer={setEditingCustomer}
      />
      <CustomerEditModal
        customer={editingCustomer}
        submitting={submitting}
        onClose={() => setEditingCustomer(null)}
        onSave={handleUpdateProfile}
      />
    </ErpListWorkspaceShell>
  );
}

export function CustomersWorkspace() {
  return (
    <ErpSuspenseBoundary loadingMessage="Loading customers...">
      <CustomersWorkspaceContent />
    </ErpSuspenseBoundary>
  );
}