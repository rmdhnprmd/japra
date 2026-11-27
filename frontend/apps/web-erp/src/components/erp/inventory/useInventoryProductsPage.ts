"use client";

import type { ProductCategoryDto, ProductDto } from "@japra/api-contract";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { canOperationalMutate } from "@/components/erp/shared/erpPermissions";
import { useErpFeedback } from "@/components/erp/shared/useErpFeedback";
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
import type { ErpButtonTabItem } from "@/components/erp/shared/ErpTabBar";

export function useInventoryProductsPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { context, selectedScope } = useWorkspaceContext();
  const feedback = useErpFeedback();

  const [redirectNotice, setRedirectNotice] = useState(() => {
    const created = searchParams.get("created");
    return created ? `Product ${created} added to the inventory catalog.` : null;
  });
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [categories, setCategories] = useState<ProductCategoryDto[]>([]);
  const [categoryFilter, setCategoryFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<ProductStatusFilter>("ALL");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [loading, setLoading] = useState(true);

  const { handleApiError } = feedback;
  const branchParam = selectedScope === "ALL" ? undefined : selectedScope;
  const canMutate = canOperationalMutate(context, "inventory.manage_products");

  useEffect(() => {
    if (searchParams.has("created")) {
      router.replace("/inventory/products", { scroll: false });
    }
  }, [router, searchParams]);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 280);
    return () => window.clearTimeout(timer);
  }, [search]);

  const reloadProducts = useCallback(async () => {
    const res = await fetchInventoryProducts({
      branch_id: branchParam,
      q: debouncedSearch || undefined,
      category_id: categoryFilter || undefined,
    });
    if (res.ok && res.data) setProducts(res.data.data);
    else handleApiError(res.data, "Failed to load inventory catalog.");
    setLoading(false);
  }, [branchParam, categoryFilter, debouncedSearch, handleApiError]);

  useEffect(() => {
    let active = true;
    fetchInventoryProducts({
      branch_id: branchParam,
      q: debouncedSearch || undefined,
      category_id: categoryFilter || undefined,
    }).then((res) => {
      if (!active) return;
      if (res.ok && res.data) setProducts(res.data.data);
      else handleApiError(res.data, "Failed to load inventory catalog.");
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [branchParam, categoryFilter, debouncedSearch, handleApiError]);

  useEffect(() => {
    let active = true;
    fetchProductCategories().then((res) => {
      if (active && res.ok && res.data?.data) setCategories(res.data.data);
    });
    return () => {
      active = false;
    };
  }, []);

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
    activeNotice: feedback.notice ?? redirectNotice,
    clearRedirectNotice: () => setRedirectNotice(null),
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
