"use client";

import type { CustomerDto } from "@japra/api-contract";
import { useCallback, useRef, useState } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { CustomerFormCard } from "@/components/erp/sales/CustomerFormCard";
import { CustomersTable } from "@/components/erp/sales/CustomersTable";
import { SalesSubNav } from "@/components/erp/sales/SalesSubNav";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ErpFeedbackAlerts";
import { ErpPageHeader } from "@/components/erp/shared/ErpPageHeader";
import { ErpStatusBox } from "@/components/erp/shared/ErpStatusBox";
import { canOperationalMutate, resolveBranchParam } from "@/components/erp/shared/erpPermissions";
import { useErpAsyncLoad } from "@/components/erp/shared/useErpAsyncLoad";
import { useErpFeedback } from "@/components/erp/shared/useErpFeedback";
import { useErpMutation } from "@/components/erp/shared/useErpMutation";
import { createCustomer, fetchCustomers, updateCustomer } from "@/lib/workspace/workspaceClient";

export function CustomersWorkspace() {
  const { context, selectedScope } = useWorkspaceContext();
  const feedback = useErpFeedback();
  const { handleApiError } = feedback;
  const { submitting, runMutation } = useErpMutation(feedback);

  const [customers, setCustomers] = useState<CustomerDto[]>([]);
  const [search, setSearch] = useState("");
  const searchRef = useRef("");

  const branchParam = resolveBranchParam(selectedScope);
  const canMutate = canOperationalMutate(context, "sales.create_order");

  const loadData = useCallback(
    async (isCurrent: () => boolean) => {
      const res = await fetchCustomers(searchRef.current || undefined);
      if (!isCurrent()) return;
      if (res.ok && res.data) setCustomers(res.data.data);
      else handleApiError(res.data, "Failed to load customers.");
    },
    [handleApiError],
  );

  const { loading, reload } = useErpAsyncLoad(loadData);

  async function handleCreate(
    payload: Parameters<typeof CustomerFormCard>[0]["onCreate"] extends (arg: infer P) => Promise<boolean> ? P : never,
  ) {
    return runMutation(() => createCustomer({ branch_id: branchParam, ...payload }), {
      errorFallback: "Failed to create customer.",
      onSuccess: async () => {
        feedback.setNotice("Customer added to directory.");
        await reload();
      },
    });
  }

  async function handleProposeLimit(customerId: string, creditLimit: number) {
    return runMutation(
      () =>
        updateCustomer(customerId, {
          branch_id: branchParam,
          credit_limit: creditLimit,
        }),
      {
        errorFallback: "Failed to propose credit limit change.",
        onSuccess: async () => {
          feedback.setNotice("Credit Limit change routed to Approval Inbox.");
          await reload();
        },
      },
    );
  }

  return (
    <div className="space-y-6">
      <ErpPageHeader
        eyebrow="B2B Sales Directory"
        title="B2B Customers & Credit Exposure"
        description="Manage customer master records, NPWP, payment terms, and Approval-gated credit limits."
      />
      <SalesSubNav />
      <ErpFeedbackAlerts
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        errorMessage={feedback.errorMessage}
        notice={feedback.notice}
      />

      {canMutate ? (
        <CustomerFormCard submitting={submitting} onCreate={handleCreate} />
      ) : null}

      <div className="flex gap-2">
        <input
          type="search"
          placeholder="Search customer code or name..."
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            searchRef.current = e.target.value;
          }}
          className="w-full max-w-sm rounded-lg border border-line-strong bg-surface px-3 py-2 text-xs text-ink"
        />
        <button
          type="button"
          onClick={() => void reload()}
          className="rounded-lg border border-line-strong bg-surface px-3 py-2 text-xs font-medium text-ink"
        >
          Filter
        </button>
      </div>

      {loading ? (
        <ErpStatusBox message="Loading customers..." />
      ) : (
        <CustomersTable
          customers={customers}
          canMutate={canMutate}
          submitting={submitting}
          onProposeLimit={handleProposeLimit}
        />
      )}
    </div>
  );
}
