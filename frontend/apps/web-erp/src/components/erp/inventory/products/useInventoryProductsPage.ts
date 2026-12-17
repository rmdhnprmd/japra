"use client";

import type { ProductCategoryDto, ProductDto } from "@japra/api-contract";
import { useCallback, useState } from "react";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpCsvExport } from "@/components/erp/shared/hooks/useErpCsvExport";
import { createCreatedRedirectBannerBuilder } from "@/components/erp/shared/hooks/useErpRedirectBanner";
import { useErpServerListFilter } from "@/components/erp/shared/hooks/useErpServerListFilter";
import { useErpWorkspaceWithRedirect } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import {
  archiveInventoryProduct,
  downloadInventoryProductsCsv,
  extractApiErrorMessage,
  fetchInventoryProducts,
  fetchProductCategories,
  isStructuredBlockPayload,
  restoreInventoryProduct,
  type InventoryProductsSummaryDto,
} from "@/lib/workspace/workspaceClient";
import {
  PRODUCT_FILTER_TABS,
  type ProductStatusFilter,
} from "./productStockUtils";
import { PRODUCT_SORT_DEFAULT_DIRS, type ProductSortKey } from "./ProductsTable";

const REDIRECT_KEYS = ["created"] as const;
const resolveCleanHref = () => "/inventory/products";
const buildRedirectBanner = createCreatedRedirectBannerBuilder(
  (created) => `Product ${created} added to the inventory catalog.`,
);

export function useInventoryProductsPage() {
  const { context, branchParam, feedback, redirectBanner, clearRedirectBanner } =
    useErpWorkspaceWithRedirect({
      redirect: {
        buildBanner: buildRedirectBanner,
        keysToStrip: REDIRECT_KEYS,
        resolveCleanHref,
      },
    });

  const [products, setProducts] = useState<ProductDto[]>([]);
  const [summary, setSummary] = useState<InventoryProductsSummaryDto | null>(null);
  const [categories, setCategories] = useState<ProductCategoryDto[]>([]);
  const [categoryFilter, setCategoryFilterState] = useState("");
  const [archiving, setArchiving] = useState(false);
  const [archiveError, setArchiveError] = useState<string | null>(null);
  const [restoringId, setRestoringId] = useState<string | null>(null);

  const filter = useErpServerListFilter<ProductStatusFilter, ProductSortKey>(
    PRODUCT_FILTER_TABS,
    {
      branchKey: branchParam,
      defaultSortKey: "sku",
      defaultSortDir: "asc",
      defaultSortDirs: PRODUCT_SORT_DEFAULT_DIRS,
    },
  );
  const { resetPage, setPaginationMeta, setStatusCounts } = filter;

  const setCategoryFilter = useCallback(
    (next: string) => {
      setCategoryFilterState(next);
      resetPage();
    },
    [resetPage],
  );

  const { handleApiError } = feedback;
  const canMutate = canOperationalMutate(context, "inventory.manage_products");

  const loadProducts = useCallback(
    async (isCurrent: () => boolean) => {
      const res = await fetchInventoryProducts({
        branch_id: branchParam,
        q: filter.debouncedSearch || undefined,
        category_id: categoryFilter || undefined,
        status: filter.statusFilter,
        page: filter.page,
        per_page: filter.perPage,
        sort: filter.sortKey,
        dir: filter.sortDir,
      });
      if (!isCurrent()) return;
      if (res.ok && res.data) {
        setProducts(res.data.data);
        setSummary(res.data.summary ?? null);
        setPaginationMeta(res.data.pagination ?? null);
        setStatusCounts(res.data.status_counts ?? null);
      } else {
        handleApiError(res.data, "Failed to load inventory catalog.");
      }
    },
    [
      branchParam,
      categoryFilter,
      filter.debouncedSearch,
      filter.statusFilter,
      filter.page,
      filter.perPage,
      filter.sortKey,
      filter.sortDir,
      setPaginationMeta,
      setStatusCounts,
      handleApiError,
    ],
  );

  const loadCategories = useCallback(async (isCurrent: () => boolean) => {
    const res = await fetchProductCategories();
    if (isCurrent() && res.ok && res.data?.data) {
      setCategories(res.data.data);
    }
  }, []);

  const { loading, reload: reloadProducts } = useErpAsyncLoad(loadProducts);
  useErpAsyncLoad(loadCategories);

  const exportCsv = useCallback(
    () =>
      downloadInventoryProductsCsv({
        branch_id: branchParam,
        q: filter.debouncedSearch || undefined,
        category_id: categoryFilter || undefined,
        status: filter.statusFilter,
        sort: filter.sortKey,
        dir: filter.sortDir,
      }),
    [
      branchParam,
      categoryFilter,
      filter.debouncedSearch,
      filter.sortDir,
      filter.sortKey,
      filter.statusFilter,
    ],
  );

  const { exportingCsv, handleExportCsv } = useErpCsvExport({
    exporter: exportCsv,
    onError: feedback.setErrorMessage,
    fallbackError: "Failed to export Products CSV.",
  });

  const clearArchiveError = useCallback(() => {
    setArchiveError(null);
  }, []);

  const archiveProduct = useCallback(
    async (productId: string): Promise<boolean> => {
      const target = products.find((item) => item.id === productId);
      setArchiving(true);
      setArchiveError(null);
      try {
        const res = await archiveInventoryProduct(productId, branchParam);
        if (res.ok) {
          feedback.setNotice(
            target
              ? `Archived product ${target.sku} (${target.name}).`
              : "Product archived.",
          );
          void reloadProducts();
          return true;
        }
        if (isStructuredBlockPayload(res.data)) {
          handleApiError(res.data, "Failed to archive product.");
        }
        setArchiveError(
          extractApiErrorMessage(res.data, "Failed to archive product.", res.status),
        );
        return false;
      } finally {
        setArchiving(false);
      }
    },
    [products, branchParam, feedback, handleApiError, reloadProducts],
  );

  const restoreProduct = useCallback(
    async (product: ProductDto): Promise<void> => {
      feedback.clearFeedback();
      setRestoringId(product.id);
      try {
        const res = await restoreInventoryProduct(product.id, branchParam);
        if (res.ok) {
          feedback.setNotice(`Restored product ${product.sku} (${product.name}).`);
          void reloadProducts();
        } else {
          handleApiError(res.data, "Failed to restore product.");
        }
      } finally {
        setRestoringId(null);
      }
    },
    [branchParam, feedback, handleApiError, reloadProducts],
  );

  return {
    canMutate,
    feedback,
    redirectBanner,
    clearRedirectNotice: clearRedirectBanner,
    filter,
    products,
    summary,
    setProducts,
    categories,
    setCategories,
    categoryFilter,
    setCategoryFilter,
    loading,
    reloadProducts,
    exportingCsv,
    handleExportCsv,
    archiving,
    archiveError,
    clearArchiveError,
    restoringId,
    archiveProduct,
    restoreProduct,
  };
}
