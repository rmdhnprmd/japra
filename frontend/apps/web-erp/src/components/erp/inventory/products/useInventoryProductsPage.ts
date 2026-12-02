"use client";

import type { ProductCategoryDto, ProductDto } from "@japra/api-contract";
import { useCallback, useMemo, useState } from "react";
import type { ErpButtonTabItem } from "@/components/erp/shared/navigation/ErpTabBar";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useDebouncedValue } from "@/components/erp/shared/hooks/useDebouncedValue";
import { createCreatedRedirectBannerBuilder } from "@/components/erp/shared/hooks/useErpRedirectBanner";
import { useErpWorkspaceWithRedirect } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import {
  fetchInventoryProducts,
  fetchProductCategories,
} from "@/lib/workspace/workspaceClient";
import {
  matchesProductStatusFilter,
  PRODUCT_FILTER_TABS,
  summarizeProductStock,
  type ProductStatusFilter,
} from "./productStockUtils";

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
  const [categories, setCategories] = useState<ProductCategoryDto[]>([]);
  const [categoryFilter, setCategoryFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<ProductStatusFilter>("ALL");
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search.trim(), 280);

  const { handleApiError } = feedback;
  const canMutate = canOperationalMutate(context, "inventory.manage_products");

  const loadProducts = useCallback(
    async (isCurrent: () => boolean) => {
      const res = await fetchInventoryProducts({
        branch_id: branchParam,
        q: debouncedSearch || undefined,
        category_id: categoryFilter || undefined,
      });
      if (!isCurrent()) return;
      if (res.ok && res.data) setProducts(res.data.data);
      else handleApiError(res.data, "Failed to load inventory catalog.");
    },
    [branchParam, categoryFilter, debouncedSearch, handleApiError],
  );

  const loadCategories = useCallback(async (isCurrent: () => boolean) => {
    const res = await fetchProductCategories();
    if (isCurrent() && res.ok && res.data?.data) {
      setCategories(res.data.data);
    }
  }, []);

  const { loading, reload: reloadProducts } = useErpAsyncLoad(loadProducts);
  useErpAsyncLoad(loadCategories);

  const productEntries = useMemo(
    () => products.map((product) => ({ product, summary: summarizeProductStock(product) })),
    [products],
  );

  const statusTabs = useMemo<ErpButtonTabItem<ProductStatusFilter>[]>(() => {
    return PRODUCT_FILTER_TABS.map((tab) => ({
      key: tab.key,
      label: tab.label,
      count:
        tab.key === "ALL"
          ? productEntries.length
          : productEntries.filter((entry) =>
              matchesProductStatusFilter(entry.product, entry.summary, tab.key),
            ).length,
    }));
  }, [productEntries]);

  const filteredProducts = useMemo(
    () =>
      statusFilter === "ALL"
        ? products
        : productEntries
            .filter((entry) => matchesProductStatusFilter(entry.product, entry.summary, statusFilter))
            .map((entry) => entry.product),
    [productEntries, products, statusFilter],
  );

  return {
    canMutate,
    feedback,
    activeNotice:
      feedback.notice ?? (redirectBanner?.kind === "notice" ? redirectBanner.text : null),
    clearRedirectNotice: clearRedirectBanner,
    products,
    setProducts,
    filteredProducts,
    categories,
    setCategories,
    categoryFilter,
    setCategoryFilter,
    statusFilter,
    setStatusFilter,
    statusTabs,
    search,
    setSearch,
    loading,
    reloadProducts,
  };
}
