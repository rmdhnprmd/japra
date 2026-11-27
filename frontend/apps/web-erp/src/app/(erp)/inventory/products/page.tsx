"use client";

import type { ProductDto } from "@japra/api-contract";
import { Plus, Tags } from "lucide-react";
import Link from "next/link";
import { Suspense, useState } from "react";
import { InventorySubNav } from "@/components/erp/inventory/InventorySubNav";
import { ProductCategoryManagerModal } from "@/components/erp/inventory/ProductCategoryManagerModal";
import { ProductEditDrawer } from "@/components/erp/inventory/ProductEditDrawer";
import { ProductsTable } from "@/components/erp/inventory/ProductsTable";
import type { ProductStatusFilter } from "@/components/erp/inventory/productStockUtils";
import { useInventoryProductsPage } from "@/components/erp/inventory/useInventoryProductsPage";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ErpFeedbackAlerts";
import { useOverlayTarget } from "@/components/erp/shared/ErpOverlay";
import { ErpPageHeader } from "@/components/erp/shared/ErpPageHeader";
import { ErpRouteGuard } from "@/components/erp/shared/ErpRouteGuard";
import { ErpTabBar } from "@/components/erp/shared/ErpTabBar";
import { fetchProductCategories } from "@/lib/workspace/workspaceClient";

function InventoryProductsContent() {
  const page = useInventoryProductsPage();
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const editTarget = useOverlayTarget<ProductDto>();

  return (
    <div className="space-y-5">
      <ErpPageHeader
        eyebrow="Inventory Core · PSAK 202"
        title="Products & Branch Stock"
        description="Per-branch Moving Average valuation, categories, POS visuals, and low-stock monitoring."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <select
              id="inventory-product-category-filter"
              aria-label="Filter products by category"
              value={page.categoryFilter}
              onChange={(e) => {
                page.clearRedirectNotice();
                page.setCategoryFilter(e.target.value);
              }}
              className="min-h-9 rounded-lg border border-line-strong bg-surface px-3 py-1.5 text-xs text-ink"
            >
              <option value="">All Categories</option>
              {page.categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
              <option value="uncategorized">Uncategorized</option>
            </select>

            <input
              id="inventory-product-search"
              name="product_search"
              aria-label="Filter products by SKU or name"
              type="search"
              autoComplete="off"
              value={page.search}
              onChange={(e) => {
                page.clearRedirectNotice();
                page.setSearch(e.target.value);
              }}
              placeholder="Filter SKU / name..."
              className="min-h-9 w-48 max-w-full rounded-lg border border-line-strong bg-surface px-3 py-1.5 text-xs text-ink sm:w-52"
            />

            {page.canMutate ? (
              <>
                <button
                  type="button"
                  onClick={() => setCategoryModalOpen(true)}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-line-strong bg-surface px-3.5 py-2 text-xs font-semibold text-ink transition hover:border-accent hover:bg-surface-2"
                >
                  <Tags className="size-3.5 text-accent" aria-hidden />
                  <span>Manage Categories</span>
                </button>
                <Link
                  href="/inventory/products/create"
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-accent-ink transition hover:opacity-90"
                >
                  <Plus className="size-3.5" aria-hidden />
                  <span>Create Product</span>
                </Link>
              </>
            ) : null}
          </div>
        }
      />

      <InventorySubNav />

      <ErpTabBar<ProductStatusFilter>
        ariaLabel="Filter products by stock status"
        activeKey={page.statusFilter}
        onChange={page.setStatusFilter}
        items={page.statusTabs}
      />

      <ErpFeedbackAlerts
        blockPayload={page.feedback.blockPayload}
        onDismissBlock={() => page.feedback.setBlockPayload(null)}
        errorMessage={page.feedback.errorMessage}
        notice={page.activeNotice}
      />

      {page.loading ? (
        <div className="rounded-2xl border border-line bg-surface p-8 text-center text-xs text-muted">
          Loading products...
        </div>
      ) : (
        <ProductsTable
          products={page.filteredProducts}
          isFiltered={
            page.statusFilter !== "ALL" || Boolean(page.search.trim()) || Boolean(page.categoryFilter)
          }
          canEdit={page.canMutate}
          onEdit={editTarget.openWith}
        />
      )}

      <ProductCategoryManagerModal
        open={categoryModalOpen}
        categories={page.categories}
        onClose={() => setCategoryModalOpen(false)}
        onCategoriesChanged={(next) => {
          page.setCategories(next);
          if (
            page.categoryFilter &&
            page.categoryFilter !== "uncategorized" &&
            !next.some((c) => c.id === page.categoryFilter)
          ) {
            page.setCategoryFilter("");
          }
          void page.reloadProducts();
        }}
      />

      <ProductEditDrawer
        open={editTarget.open}
        product={editTarget.target}
        categories={page.categories}
        onClose={editTarget.close}
        onExited={editTarget.clear}
        onSaved={(updated) => {
          page.setProducts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
          page.feedback.setNotice(`Updated product ${updated.sku} (${updated.name}).`);
          void fetchProductCategories().then((res) => {
            if (res.ok && res.data?.data) page.setCategories(res.data.data);
          });
        }}
      />
    </div>
  );
}

export default function InventoryProductsPage() {
  return (
    <ErpRouteGuard requireOperationSubItem={{ operationKey: "inventory", subKey: "inventory-products" }}>
      <Suspense
        fallback={
          <div className="rounded-2xl border border-line bg-surface p-8 text-center text-xs text-muted">
            Loading products...
          </div>
        }
      >
        <InventoryProductsContent />
      </Suspense>
    </ErpRouteGuard>
  );
}
