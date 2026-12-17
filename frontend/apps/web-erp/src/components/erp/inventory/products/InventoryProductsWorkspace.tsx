"use client";

import type { ProductDto } from "@japra/api-contract";
import { Download, Tags } from "lucide-react";
import { useState } from "react";
import {
  ErpButton,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSearchInput } from "@/components/erp/shared/forms/ErpSearchInput";
import { useOverlayTarget } from "@/components/erp/shared/overlays/ErpOverlay";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { ErpRefreshButton } from "@/components/erp/shared/ui/ErpRefreshButton";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";
import { fetchProductCategories } from "@/lib/workspace/workspaceClient";
import { InventorySubNav } from "../InventorySubNav";
import { InventoryProductsSummaryStrip } from "./InventoryProductsSummaryStrip";
import { ProductArchiveModal } from "./ProductArchiveModal";
import { ProductCategoryManagerModal } from "./ProductCategoryManagerModal";
import { ProductEditDrawer } from "./ProductEditDrawer";
import { ProductsTable } from "./ProductsTable";
import type { ProductStatusFilter } from "./productStockUtils";
import { useInventoryProductsPage } from "./useInventoryProductsPage";

function InventoryProductsContent() {
  const page = useInventoryProductsPage();
  const { filter } = page;
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const editTarget = useOverlayTarget<ProductDto>();
  const archiveTarget = useOverlayTarget<ProductDto>();

  return (
    <ErpListWorkspaceShell<ProductStatusFilter>
      title="Products & Branch Stock"
      description="Per-branch Moving Average valuation, categories, POS visuals, and low-stock monitoring."
      createAction={{
        href: "/inventory/products/create",
        label: "Product",
        visible: page.canMutate,
      }}
      sheetActions={
        <div className="flex w-full min-w-0 flex-wrap items-center justify-end gap-2 sm:w-auto">
          <ErpSelect
            id="inventory-product-category-filter"
            noMargin
            aria-label="Filter products by category"
            value={page.categoryFilter}
            onChange={(e) => {
              page.clearRedirectNotice();
              page.setCategoryFilter(e.target.value);
            }}
            className="min-h-9 w-auto py-1.5"
          >
            <option value="">All Categories</option>
            {page.categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
            <option value="uncategorized">Uncategorized</option>
          </ErpSelect>

          <ErpSearchInput
            id="inventory-product-search"
            name="product_search"
            aria-label="Filter products by SKU or name"
            value={filter.search}
            onChange={(e) => {
              page.clearRedirectNotice();
              filter.setSearch(e.target.value);
            }}
            placeholder="Filter SKU / name..."
            containerClassName="w-48 max-w-full sm:w-52"
          />

          <ErpRefreshButton
            refreshing={page.loading}
            disabled={page.loading || page.archiving || Boolean(page.restoringId)}
            onClick={() => void page.reloadProducts()}
            ariaLabel="Refresh products"
            rounded="xl"
            className="size-9 shrink-0 px-0"
          />

          <ErpButton
            type="button"
            variant="secondary"
            size="sm"
            rounded="xl"
            className="min-h-9 shrink-0 gap-1.5 whitespace-nowrap px-3.5"
            disabled={page.loading || page.exportingCsv}
            onClick={() => void page.handleExportCsv()}
          >
            <Download className="size-3.5 shrink-0" aria-hidden />
            <span>{page.exportingCsv ? "Exporting..." : "Export CSV"}</span>
          </ErpButton>

          {page.canMutate ? (
            <ErpButton
              variant="secondary"
              rounded="xl"
              onClick={() => setCategoryModalOpen(true)}
              className="min-h-9 px-3.5 font-semibold"
            >
              <Tags className="size-3.5 text-accent" aria-hidden />
              <span>Manage Categories</span>
            </ErpButton>
          ) : null}
        </div>
      }
      subNav={<InventorySubNav />}
      tabs={{
        ariaLabel: "Filter products by stock status",
        activeKey: filter.statusFilter,
        onChange: filter.setStatusFilter,
        items: filter.statusTabs,
        className: "lg:flex-wrap 2xl:flex-nowrap",
      }}
      feedback={page.feedback}
      redirectBanner={page.redirectBanner}
      onDismissRedirectBanner={page.clearRedirectNotice}
      beforeContent={
        !page.loading && page.summary && page.summary.active_skus > 0 ? (
          <InventoryProductsSummaryStrip summary={page.summary} />
        ) : undefined
      }
      loading={page.loading}
      loadingMessage="Loading products..."
      pagination={{
        pagination: filter.paginationMeta,
        onPageChange: filter.setPage,
        onPerPageChange: filter.setPerPage,
        disabled: page.loading,
      }}
      overlays={
        <>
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
              void page.reloadProducts();
            }}
          />

          <ProductArchiveModal
            open={archiveTarget.open}
            product={archiveTarget.target}
            submitting={page.archiving}
            errorMessage={page.archiveError}
            onClose={archiveTarget.close}
            onExited={() => {
              archiveTarget.clear();
              page.clearArchiveError();
            }}
            onConfirm={async (id) => {
              const ok = await page.archiveProduct(id);
              if (ok) archiveTarget.close();
              return ok;
            }}
          />
        </>
      }
    >
      <ProductsTable
        products={page.products}
        isFiltered={filter.isFiltered || Boolean(page.categoryFilter)}
        sortKey={filter.sortKey}
        sortDir={filter.sortDir}
        onToggleSort={filter.toggleSort}
        canEdit={page.canMutate}
        onEdit={editTarget.openWith}
        onArchive={(product) => {
          page.clearArchiveError();
          archiveTarget.openWith(product);
        }}
        onRestore={(product) => void page.restoreProduct(product)}
      />
    </ErpListWorkspaceShell>
  );
}

export function InventoryProductsWorkspace() {
  return (
    <ErpSuspenseBoundary loadingMessage="Loading products...">
      <InventoryProductsContent />
    </ErpSuspenseBoundary>
  );
}
