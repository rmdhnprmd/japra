"use client";

import type { SalesOrderDto, SalesOrderStatus } from "@japra/api-contract";
import { useSearchParams } from "next/navigation";
import { useCallback, useState } from "react";
import { SalesOrdersList } from "@/components/erp/sales/SalesOrdersList";
import { SalesSubNav } from "@/components/erp/sales/SalesSubNav";
import {
  extractApiErrorCode,
  matchesSalesDocumentSearch,
} from "@/components/erp/sales/salesDocumentUtils";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ErpListWorkspaceShell";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ErpSuspenseBoundary";
import { canOperationalMutate } from "@/components/erp/shared/erpPermissions";
import { useErpAsyncLoad } from "@/components/erp/shared/useErpAsyncLoad";
import {
  useErpListFilter,
  type StatusLabelOption,
} from "@/components/erp/shared/useErpListFilter";
import { createModeRedirectBannerBuilder } from "@/components/erp/shared/useErpRedirectBanner";
import { useErpWorkspaceWithRedirect } from "@/components/erp/shared/useErpWorkspaceBootstrap";
import { fetchSalesOrders, submitSalesOrder } from "@/lib/workspace/workspaceClient";

type SalesOrderStatusFilter = "ALL" | SalesOrderStatus;

const SALES_ORDER_STATUS_LABELS: ReadonlyArray<StatusLabelOption<SalesOrderStatusFilter>> = [
  { key: "ALL", label: "All" },
  { key: "DRAFT", label: "Draft" },
  { key: "PENDING_APPROVAL", label: "Pending Approval" },
  { key: "CONFIRMED", label: "Confirmed" },
  { key: "PARTIALLY_DELIVERED", label: "Partially Delivered" },
  { key: "DELIVERED", label: "Delivered" },
  { key: "PARTIALLY_PAID", label: "Partially Paid" },
  { key: "PAID", label: "Paid" },
  { key: "CANCELLED", label: "Cancelled" },
];

const REDIRECT_PARAM_KEYS = ["created", "mode", "so_id"] as const;

const buildRedirectBanner = createModeRedirectBannerBuilder({
  modes: {
    confirmed: (created) => ({
      kind: "notice",
      text: `Cash Sales Order ${created} created, confirmed immediately, and stock committed.`,
    }),
    pending_approval: (created) => ({
      kind: "notice",
      text: `Sales Order ${created} created, committed stock reserved, and submitted to Approval Inbox.`,
    }),
    credit_exceeded: (created) => ({
      kind: "error",
      text: `Draft Sales Order ${created} saved, but projected AR exceeds customer credit limit. Use Escalate Credit Override below if needed.`,
    }),
    submit_failed: (created) => ({
      kind: "error",
      text: `Draft Sales Order ${created} saved, but automatic submission failed. Click Submit Order in the list below.`,
    }),
  },
  fallback: (created) => ({
    kind: "notice",
    text: `Draft Sales Order ${created} created.`,
  }),
});

function matchesSalesOrderSearch(so: SalesOrderDto, query: string): boolean {
  return matchesSalesDocumentSearch(so.so_number, so, query);
}

function SalesOrdersWorkspaceContent() {
  const searchParams = useSearchParams();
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
      resolveCleanHref: () => "/sales/orders",
    },
  });
  const { handleApiError } = feedback;

  const [orders, setOrders] = useState<SalesOrderDto[]>([]);
  const [overridePendingSoId, setOverridePendingSoId] = useState<string | null>(
    () => searchParams.get("so_id"),
  );

  const {
    search,
    setSearch,
    statusFilter,
    setStatusFilter,
    statusTabs,
    filteredItems: filteredOrders,
    isFiltered,
  } = useErpListFilter(orders, SALES_ORDER_STATUS_LABELS, matchesSalesOrderSearch);

  const canMutate = canOperationalMutate(context, "sales.create_order");

  const loadData = useCallback(
    async (isCurrent: () => boolean) => {
      const soRes = await fetchSalesOrders({ branch_id: branchParam });
      if (!isCurrent()) return;
      if (soRes.ok && soRes.data) setOrders(soRes.data.data);
      else handleApiError(soRes.data, "Failed to load Sales Orders.");
    },
    [branchParam, handleApiError],
  );

  const { loading, reload } = useErpAsyncLoad(loadData);

  async function handleSubmitOrder(soId: string, escalateOverride = false) {
    clearRedirectBanner();
    await runMutation(
      () => submitSalesOrder(soId, { escalate_credit_override: escalateOverride }),
      {
        errorFallback: "Failed to submit Sales Order.",
        onError: (res) => {
          if (extractApiErrorCode(res.data) === "CREDIT_LIMIT_EXCEEDED") {
            setOverridePendingSoId(soId);
          }
        },
        onSuccess: async (res) => {
          setOverridePendingSoId(null);
          feedback.setNotice(
            res.data?.approval_item_id
              ? "Sales Order submitted to Approval Inbox and committed stock reserved."
              : "Cash Sales Order confirmed immediately and stock committed.",
          );
          await reload();
        },
      },
    );
  }

  return (
    <ErpListWorkspaceShell<SalesOrderStatusFilter>
      title="Sales Orders (SO)"
      description="Reserve available branch inventory, check customer credit limits, and trigger Approval Inbox for Credit/Special-Discount orders."
      search={{
        id: "sales-order-search",
        name: "sales_order_search",
        ariaLabel: "Filter sales orders by SO number, customer, branch, or SKU",
        value: search,
        onChange: setSearch,
        placeholder: "Filter SO / customer / SKU...",
      }}
      createAction={{
        href: "/sales/orders/create",
        label: "Create Sales Order",
        visible: canMutate,
      }}
      subNav={<SalesSubNav />}
      tabs={{
        ariaLabel: "Filter Sales Orders by status",
        activeKey: statusFilter,
        onChange: setStatusFilter,
        items: statusTabs,
      }}
      feedback={feedback}
      redirectBanner={redirectBanner}
      loading={loading}
      loadingMessage="Loading Sales Orders..."
    >
      <SalesOrdersList
        orders={filteredOrders}
        isFiltered={isFiltered}
        canMutate={canMutate}
        submitting={submitting}
        overridePendingSoId={overridePendingSoId}
        onSubmitOrder={handleSubmitOrder}
      />
    </ErpListWorkspaceShell>
  );
}

export function SalesOrdersWorkspace() {
  return (
    <ErpSuspenseBoundary loadingMessage="Loading Sales Orders...">
      <SalesOrdersWorkspaceContent />
    </ErpSuspenseBoundary>
  );
}
