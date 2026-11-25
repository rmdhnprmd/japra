"use client";

import type { ProductDto, PurchaseOrderDto, SupplierDto } from "@japra/api-contract";
import { useCallback, useEffect, useState } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { PurchaseOrderFormCard } from "@/components/erp/purchasing/PurchaseOrderFormCard";
import { PurchaseOrdersTable } from "@/components/erp/purchasing/PurchaseOrdersTable";
import { PurchasingSubNav } from "@/components/erp/purchasing/PurchasingSubNav";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ErpFeedbackAlerts";
import { ErpPageHeader } from "@/components/erp/shared/ErpPageHeader";
import { useErpFeedback } from "@/components/erp/shared/useErpFeedback";
import {
  createPurchaseOrder,
  fetchInventoryProducts,
  fetchPurchaseOrders,
  fetchSuppliers,
  submitPurchaseOrder,
} from "@/lib/workspace/workspaceClient";

export default function PurchasingOrdersPage() {
  const { context, selectedScope } = useWorkspaceContext();
  const feedback = useErpFeedback();
  const [orders, setOrders] = useState<PurchaseOrderDto[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierDto[]>([]);
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const { handleApiError } = feedback;
  const branchParam = selectedScope === "ALL" ? undefined : selectedScope;
  const canMutate = Boolean(
    context &&
      (!context.user.is_tenant_admin || context.tenant?.status === "TRIAL") &&
      context.user.permissions.includes("purchasing.create_po"),
  );

  const loadData = useCallback(async () => {
    const [poRes, supRes, prodRes] = await Promise.all([
      fetchPurchaseOrders({ branch_id: branchParam }),
      fetchSuppliers(),
      fetchInventoryProducts({ branch_id: branchParam }),
    ]);
    if (poRes.ok && poRes.data) setOrders(poRes.data.data);
    else handleApiError(poRes.data, "Failed to load Purchase Orders.");
    if (supRes.ok && supRes.data) setSuppliers(supRes.data.data);
    if (prodRes.ok && prodRes.data) setProducts(prodRes.data.data);
    setLoading(false);
  }, [branchParam, handleApiError]);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchPurchaseOrders({ branch_id: branchParam }),
      fetchSuppliers(),
      fetchInventoryProducts({ branch_id: branchParam }),
    ]).then(([poRes, supRes, prodRes]) => {
      if (!active) return;
      if (poRes.ok && poRes.data) setOrders(poRes.data.data);
      else handleApiError(poRes.data, "Failed to load Purchase Orders.");
      if (supRes.ok && supRes.data) setSuppliers(supRes.data.data);
      if (prodRes.ok && prodRes.data) setProducts(prodRes.data.data);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [branchParam, handleApiError]);

  async function handleCreate(payload: Parameters<typeof createPurchaseOrder>[0]): Promise<boolean> {
    feedback.clearFeedback();
    setSubmitting(true);
    const res = await createPurchaseOrder({ ...payload, branch_id: branchParam });
    setSubmitting(false);
    if (!res.ok) {
      feedback.handleApiError(res.data, "Failed to create Purchase Order.");
      return false;
    }
    feedback.setNotice("Purchase Order draft created.");
    await loadData();
    return true;
  }

  async function handleSubmit(poId: string) {
    feedback.clearFeedback();
    setSubmitting(true);
    const res = await submitPurchaseOrder(poId);
    setSubmitting(false);
    if (!res.ok) return feedback.handleApiError(res.data, "Failed to submit PO for approval.");
    feedback.setNotice("Purchase Order submitted to Approval Inbox.");
    await loadData();
  }

  return (
    <div className="space-y-5">
      <ErpPageHeader
        eyebrow="Purchasing · Commercial Procurement"
        title="Purchase Orders"
        description="Draft supplier orders, route through multi-tier Approval Inbox, and track receiving progress."
      />
      <PurchasingSubNav />
      <ErpFeedbackAlerts
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        errorMessage={feedback.errorMessage}
        notice={feedback.notice}
      />
      {canMutate ? (
        <PurchaseOrderFormCard
          suppliers={suppliers}
          products={products}
          submitting={submitting}
          onCreate={handleCreate}
        />
      ) : null}
      {loading ? (
        <div className="rounded-2xl border border-line bg-surface p-8 text-center text-xs text-muted">
          Loading Purchase Orders...
        </div>
      ) : (
        <PurchaseOrdersTable
          orders={orders}
          canSubmit={canMutate}
          submitting={submitting}
          onSubmitPo={handleSubmit}
        />
      )}
    </div>
  );
}
