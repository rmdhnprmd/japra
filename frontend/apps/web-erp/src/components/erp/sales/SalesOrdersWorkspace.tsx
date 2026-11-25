"use client";

import type { CustomerDto, ProductDto, SalesOrderDto } from "@japra/api-contract";
import { useCallback, useState } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { SalesOrderFormCard } from "@/components/erp/sales/SalesOrderFormCard";
import { SalesOrdersList } from "@/components/erp/sales/SalesOrdersList";
import { SalesSubNav } from "@/components/erp/sales/SalesSubNav";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ErpFeedbackAlerts";
import { ErpPageHeader } from "@/components/erp/shared/ErpPageHeader";
import { ErpStatusBox } from "@/components/erp/shared/ErpStatusBox";
import { canOperationalMutate, resolveBranchParam } from "@/components/erp/shared/erpPermissions";
import { useErpAsyncLoad } from "@/components/erp/shared/useErpAsyncLoad";
import { useErpFeedback } from "@/components/erp/shared/useErpFeedback";
import { useErpMutation } from "@/components/erp/shared/useErpMutation";
import {
  createSalesOrder,
  fetchCustomers,
  fetchInventoryProducts,
  fetchSalesOrders,
  submitSalesOrder,
} from "@/lib/workspace/workspaceClient";

export function SalesOrdersWorkspace() {
  const { context, selectedScope } = useWorkspaceContext();
  const feedback = useErpFeedback();
  const { handleApiError } = feedback;
  const { submitting, runMutation } = useErpMutation(feedback);

  const [orders, setOrders] = useState<SalesOrderDto[]>([]);
  const [customers, setCustomers] = useState<CustomerDto[]>([]);
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [overridePendingSoId, setOverridePendingSoId] = useState<string | null>(null);

  const branchParam = resolveBranchParam(selectedScope);
  const canMutate = canOperationalMutate(context, "sales.create_order");

  const loadData = useCallback(
    async (isCurrent: () => boolean) => {
      const [soRes, custRes, prodRes] = await Promise.all([
        fetchSalesOrders({ branch_id: branchParam }),
        fetchCustomers(),
        fetchInventoryProducts({ branch_id: branchParam }),
      ]);
      if (!isCurrent()) return;
      if (soRes.ok && soRes.data) setOrders(soRes.data.data);
      else handleApiError(soRes.data, "Failed to load Sales Orders.");
      if (custRes.ok && custRes.data) setCustomers(custRes.data.data);
      if (prodRes.ok && prodRes.data) setProducts(prodRes.data.data);
    },
    [branchParam, handleApiError],
  );

  const { loading, reload } = useErpAsyncLoad(loadData);

  async function handleCreate(payload: Parameters<typeof SalesOrderFormCard>[0]["onCreate"] extends (arg: infer P) => Promise<boolean> ? P : never) {
    return runMutation(
      () => createSalesOrder({ branch_id: branchParam, ...payload }),
      {
        errorFallback: "Failed to create Sales Order.",
        onSuccess: async () => {
          feedback.setNotice("Sales Order draft created.");
          await reload();
        },
      },
    );
  }

  async function handleSubmitOrder(soId: string, escalateOverride = false) {
    await runMutation(
      () => submitSalesOrder(soId, { escalate_credit_override: escalateOverride }),
      {
        errorFallback: "Failed to submit Sales Order.",
        onError: (res) => {
          const errCode =
            res.data && typeof res.data === "object" && "error" in res.data
              ? String(res.data.error)
              : "";
          if (errCode === "CREDIT_LIMIT_EXCEEDED") {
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
    <div className="space-y-6">
      <ErpPageHeader
        eyebrow="B2B Fulfillment"
        title="Sales Orders (SO)"
        description="Reserve available branch inventory, check customer credit limits, and trigger Approval Inbox for Credit/Special-Discount orders."
      />
      <SalesSubNav />
      <ErpFeedbackAlerts
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        errorMessage={feedback.errorMessage}
        notice={feedback.notice}
      />

      {canMutate ? (
        <SalesOrderFormCard
          customers={customers}
          products={products}
          submitting={submitting}
          onCreate={handleCreate}
        />
      ) : null}

      {loading ? (
        <ErpStatusBox message="Loading Sales Orders..." />
      ) : (
        <SalesOrdersList
          orders={orders}
          canMutate={canMutate}
          submitting={submitting}
          overridePendingSoId={overridePendingSoId}
          onSubmitOrder={handleSubmitOrder}
        />
      )}
    </div>
  );
}
