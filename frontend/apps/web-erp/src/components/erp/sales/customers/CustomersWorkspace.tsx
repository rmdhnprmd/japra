"use client";

import type { CustomerDto, PaginationMetaDto } from "@japra/api-contract";
import { useCallback, useState } from "react";
import { CustomerDeleteModal } from "@/components/erp/sales/customers/CustomerDeleteModal";
import {
  CustomerEditModal,
  type UpdateCustomerProfilePayload,
} from "@/components/erp/sales/customers/CustomerEditModal";
import { CustomerProposeLimitModal } from "@/components/erp/sales/customers/CustomerProposeLimitModal";
import {
  CUSTOMER_SORT_DEFAULT_DIRS,
  CustomersTable,
  type CustomerSortKey,
} from "@/components/erp/sales/customers/CustomersTable";
import { SalesSubNav } from "@/components/erp/sales/SalesSubNav";
import { useDebouncedValue } from "@/components/erp/shared/hooks/useDebouncedValue";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpPagination } from "@/components/erp/shared/hooks/useErpPagination";
import { useErpSort } from "@/components/erp/shared/hooks/useErpSort";
import { createCreatedRedirectBannerBuilder } from "@/components/erp/shared/hooks/useErpRedirectBanner";
import { useErpWorkspaceWithRedirect } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import { useOverlayTarget } from "@/components/erp/shared/overlays/ErpOverlay";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import { deleteCustomer, fetchCustomers, updateCustomer } from "@/lib/workspace/workspaceClient";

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
  const [paginationMeta, setPaginationMeta] = useState<PaginationMetaDto | null>(null);
  const [search, setSearchState] = useState("");
  const editTarget = useOverlayTarget<CustomerDto>();
  const limitTarget = useOverlayTarget<CustomerDto>();
  const deleteTarget = useOverlayTarget<CustomerDto>();
  const debouncedSearch = useDebouncedValue(search, 300);
  const { page, perPage, setPage, setPerPage, resetPage } = useErpPagination();
  const { sortKey, sortDir, toggleSort } = useErpSort<CustomerSortKey>({
    defaultKey: "name",
    defaultDir: "asc",
    defaultDirs: CUSTOMER_SORT_DEFAULT_DIRS,
    onChange: resetPage,
  });

  const setSearch = useCallback(
    (next: string) => {
      setSearchState(next);
      resetPage();
    },
    [resetPage],
  );

  const canMutate = canOperationalMutate(context, "sales.create_order");

  const loadData = useCallback(
    async (isCurrent: () => boolean) => {
      const res = await fetchCustomers({
        q: debouncedSearch.trim() || undefined,
        page,
        per_page: perPage,
        sort: sortKey,
        dir: sortDir,
      });
      if (!isCurrent()) return;
      if (res.ok && res.data) {
        setCustomers(res.data.data);
        setPaginationMeta(res.data.pagination ?? null);
      } else {
        handleApiError(res.data, "Failed to load customers.");
      }
    },
    [debouncedSearch, page, perPage, sortKey, sortDir, handleApiError],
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

  return (
    <ErpListWorkspaceShell
      title="B2B Customers & Credit Exposure"
      description="Manage customer master records, NPWP, payment terms, and Approval-gated credit limits."
      search={{
        id: "customer-search",
        name: "customer_search",
        ariaLabel: "Filter customers by code, name, PIC, location, or email",
        value: search,
        onChange: setSearch,
        placeholder: "Filter code, name, PIC, location, or email...",
        containerClassName: "sm:w-72",
      }}
      createAction={{
        href: "/sales/customers/create",
        label: "Customer",
        visible: canMutate,
      }}
      actionsPlacement="sheet"
      subNav={<SalesSubNav />}
      feedback={feedback}
      redirectBanner={redirectBanner}
      loading={loading}
      loadingMessage="Loading customers..."
      pagination={{
        pagination: paginationMeta,
        onPageChange: setPage,
        onPerPageChange: setPerPage,
        disabled: loading || submitting,
      }}
      overlays={
        <>
          <CustomerEditModal
            customer={editTarget.target}
            open={editTarget.open}
            submitting={submitting}
            onClose={editTarget.close}
            onExited={editTarget.clear}
            onSave={handleUpdateProfile}
          />
          <CustomerProposeLimitModal
            customer={limitTarget.target}
            open={limitTarget.open}
            submitting={submitting}
            onClose={limitTarget.close}
            onExited={limitTarget.clear}
            onSave={handleProposeLimit}
          />
          <CustomerDeleteModal
            customer={deleteTarget.target}
            open={deleteTarget.open}
            submitting={submitting}
            errorMessage={feedback.errorMessage}
            onClose={deleteTarget.close}
            onExited={deleteTarget.clear}
            onConfirm={handleDeleteCustomer}
          />
        </>
      }
    >
      <CustomersTable
        sortKey={sortKey}
        sortDir={sortDir}
        onToggleSort={toggleSort}
        customers={customers}
        canMutate={canMutate}
        isFiltered={Boolean(debouncedSearch.trim())}
        submitting={submitting}
        onProposeLimit={limitTarget.openWith}
        onEditCustomer={editTarget.openWith}
        onDeleteCustomer={(customer) => {
          feedback.clearFeedback();
          clearRedirectBanner();
          deleteTarget.openWith(customer);
        }}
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
