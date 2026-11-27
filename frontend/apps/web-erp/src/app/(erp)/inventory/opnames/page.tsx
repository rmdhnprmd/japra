"use client";

import type { ProductDto, StockOpnameDto } from "@japra/api-contract";
import { useCallback, useEffect, useState } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { InventorySubNav } from "@/components/erp/inventory/InventorySubNav";
import { OpnameWorkspace } from "@/components/erp/inventory/OpnameWorkspace";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ErpFeedbackAlerts";
import { ErpPageHeader } from "@/components/erp/shared/ErpPageHeader";
import { ErpRouteGuard } from "@/components/erp/shared/ErpRouteGuard";
import { useErpFeedback } from "@/components/erp/shared/useErpFeedback";
import {
  fetchInventoryProducts,
  fetchStockOpnames,
  recordOpnameLines,
  startStockOpname,
  submitStockOpname,
} from "@/lib/workspace/workspaceClient";

function InventoryOpnamesContent() {
  const { context, selectedScope } = useWorkspaceContext();
  const feedback = useErpFeedback();
  const [opnames, setOpnames] = useState<StockOpnameDto[]>([]);
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const { handleApiError } = feedback;
  const branchParam = selectedScope === "ALL" ? undefined : selectedScope;
  const canMutate = Boolean(
    context &&
      (!context.user.is_tenant_admin || context.tenant?.status === "TRIAL") &&
      context.user.permissions.includes("inventory.stock_opname"),
  );

  const loadData = useCallback(async () => {
    const [opRes, prodRes] = await Promise.all([
      fetchStockOpnames(branchParam),
      fetchInventoryProducts({ branch_id: branchParam }),
    ]);
    if (opRes.ok && opRes.data) setOpnames(opRes.data.data);
    else handleApiError(opRes.data, "Failed to load stock opnames.");
    if (prodRes.ok && prodRes.data) setProducts(prodRes.data.data);
    setLoading(false);
  }, [branchParam, handleApiError]);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchStockOpnames(branchParam),
      fetchInventoryProducts({ branch_id: branchParam }),
    ]).then(([opRes, prodRes]) => {
      if (!active) return;
      if (opRes.ok && opRes.data) setOpnames(opRes.data.data);
      else handleApiError(opRes.data, "Failed to load stock opnames.");
      if (prodRes.ok && prodRes.data) setProducts(prodRes.data.data);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [branchParam, handleApiError]);

  async function handleStart(notes: string) {
    feedback.clearFeedback();
    setSubmitting(true);
    const res = await startStockOpname({ branch_id: branchParam, notes: notes || undefined });
    setSubmitting(false);
    if (!res.ok) return feedback.handleApiError(res.data, "Failed to start stock opname.");
    feedback.setNotice("Stock Opname session started.");
    await loadData();
  }

  async function handleRecordLine(opnameId: string, productId: string, countedQty: number) {
    feedback.clearFeedback();
    setSubmitting(true);
    const res = await recordOpnameLines(opnameId, [{ product_id: productId, counted_qty: countedQty }]);
    setSubmitting(false);
    if (!res.ok) return feedback.handleApiError(res.data, "Failed to record opname count.");
    feedback.setNotice("Physical count recorded with timestamped snapshot.");
    await loadData();
  }

  async function handleSubmit(opnameId: string) {
    feedback.clearFeedback();
    setSubmitting(true);
    const res = await submitStockOpname(opnameId);
    setSubmitting(false);
    if (!res.ok) return feedback.handleApiError(res.data, "Failed to submit opname.");
    feedback.setNotice("Stock Opname submitted to Approval Inbox.");
    await loadData();
  }

  return (
    <div className="space-y-5">
      <ErpPageHeader
        eyebrow="Inventory · Physical Count"
        title="Stock Opname"
        description="Timestamped per-SKU physical count snapshots routed to Approval Inbox before posting GL adjustments."
      />
      <InventorySubNav />
      <ErpFeedbackAlerts
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        errorMessage={feedback.errorMessage}
        notice={feedback.notice}
      />
      {loading ? (
        <div className="rounded-2xl border border-line bg-surface p-8 text-center text-xs text-muted">
          Loading opname sessions...
        </div>
      ) : (
        <OpnameWorkspace
          opnames={opnames}
          products={products}
          canMutate={canMutate}
          submitting={submitting}
          onStart={handleStart}
          onRecordLine={handleRecordLine}
          onSubmit={handleSubmit}
        />
      )}
    </div>
  );
}

export default function InventoryOpnamesPage() {
  return (
    <ErpRouteGuard requireOperationSubItem={{ operationKey: "inventory", subKey: "inventory-opnames" }}>
      <InventoryOpnamesContent />
    </ErpRouteGuard>
  );
}
