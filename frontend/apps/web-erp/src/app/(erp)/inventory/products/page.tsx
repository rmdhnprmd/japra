"use client";

import type { ProductDto } from "@japra/api-contract";
import { useCallback, useEffect, useState } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { InventorySubNav } from "@/components/erp/inventory/InventorySubNav";
import { ProductFormCard } from "@/components/erp/inventory/ProductFormCard";
import { ProductsTable } from "@/components/erp/inventory/ProductsTable";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ErpFeedbackAlerts";
import { ErpPageHeader } from "@/components/erp/shared/ErpPageHeader";
import { useErpFeedback } from "@/components/erp/shared/useErpFeedback";
import { createInventoryProduct, fetchInventoryProducts } from "@/lib/workspace/workspaceClient";

export default function InventoryProductsPage() {
  const { context, selectedScope } = useWorkspaceContext();
  const feedback = useErpFeedback();
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const { handleApiError } = feedback;
  const branchParam = selectedScope === "ALL" ? undefined : selectedScope;
  const canMutate = Boolean(
    context &&
      (!context.user.is_tenant_admin || context.tenant?.status === "TRIAL") &&
      context.user.permissions.includes("inventory.manage_products"),
  );

  const loadProducts = useCallback(async () => {
    const res = await fetchInventoryProducts({ branch_id: branchParam, q: search.trim() || undefined });
    if (res.ok && res.data) {
      setProducts(res.data.data);
    } else {
      handleApiError(res.data, "Failed to load inventory catalog.");
    }
    setLoading(false);
  }, [branchParam, search, handleApiError]);

  useEffect(() => {
    let active = true;
    fetchInventoryProducts({ branch_id: branchParam, q: search.trim() || undefined }).then((res) => {
      if (!active) return;
      if (res.ok && res.data) setProducts(res.data.data);
      else handleApiError(res.data, "Failed to load inventory catalog.");
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [branchParam, search, handleApiError]);

  async function handleCreate(payload: Parameters<typeof createInventoryProduct>[0]): Promise<boolean> {
    feedback.clearFeedback();
    setSubmitting(true);
    const res = await createInventoryProduct({ ...payload, branch_id: branchParam });
    setSubmitting(false);

    if (!res.ok) {
      feedback.handleApiError(res.data, "Failed to create product.");
      return false;
    }

    feedback.setNotice(`Product ${payload.sku.toUpperCase()} created.`);
    await loadProducts();
    return true;
  }

  return (
    <div className="space-y-5">
      <ErpPageHeader
        eyebrow="Inventory Core · PSAK 202"
        title="Products & Branch Stock"
        description="Per-branch Moving Average valuation, multi-UoM conversions, and low-stock monitoring."
        actions={
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter SKU / name..."
            className="rounded-lg border border-line-strong bg-surface px-3 py-1.5 text-xs text-ink"
          />
        }
      />

      <InventorySubNav />

      <ErpFeedbackAlerts
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        errorMessage={feedback.errorMessage}
        notice={feedback.notice}
      />

      {canMutate ? <ProductFormCard submitting={submitting} onCreate={handleCreate} /> : null}

      {loading ? (
        <div className="rounded-2xl border border-line bg-surface p-8 text-center text-xs text-muted">
          Loading products...
        </div>
      ) : (
        <ProductsTable products={products} />
      )}
    </div>
  );
}
