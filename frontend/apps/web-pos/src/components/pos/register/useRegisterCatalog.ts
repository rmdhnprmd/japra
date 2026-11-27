"use client";

import type { PosCatalogProductDto } from "@japra/api-contract";
import { notify } from "@japra/ui/toast";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { usePosRegisterSearch } from "./PosRegisterSearchContext";

interface UseRegisterCatalogOptions {
  catalog: PosCatalogProductDto[];
  isBlocked: boolean;
  onAddProduct: (product: PosCatalogProductDto) => void;
}

export function useRegisterCatalog({
  catalog,
  isBlocked,
  onAddProduct,
}: UseRegisterCatalogOptions) {
  const regSearch = usePosRegisterSearch();
  const [fallbackSearch, setFallbackSearch] = useState("");
  const [selectedCategoryId, setSelectedCategoryId] = useState("ALL");

  const search = regSearch ? regSearch.searchQuery : fallbackSearch;
  const setSearch = useCallback(
    (value: string) => {
      if (regSearch) {
        regSearch.setSearchQuery(value);
      } else {
        setFallbackSearch(value);
      }
    },
    [regSearch],
  );

  const { hasUncategorizedProducts, categoryCounts } = useMemo(() => {
    const counts: Record<string, number> = { UNCATEGORIZED: 0 };
    let uncategorized = false;
    for (const item of catalog) {
      if (item.category_id) {
        counts[item.category_id] = (counts[item.category_id] ?? 0) + 1;
      } else {
        counts.UNCATEGORIZED += 1;
        uncategorized = true;
      }
    }
    return { hasUncategorizedProducts: uncategorized, categoryCounts: counts };
  }, [catalog]);

  const filteredCatalog = useMemo(() => {
    const byCategory =
      selectedCategoryId === "ALL"
        ? catalog
        : selectedCategoryId === "UNCATEGORIZED"
          ? catalog.filter((p) => !p.category_id)
          : catalog.filter((p) => p.category_id === selectedCategoryId);

    const q = search.trim().toLowerCase();
    if (!q) return byCategory;
    return byCategory.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.barcode && p.barcode.toLowerCase().includes(q)) ||
        (p.short_description && p.short_description.toLowerCase().includes(q)),
    );
  }, [catalog, search, selectedCategoryId]);

  const handleBarcodeSubmit = useCallback(
    (e?: FormEvent) => {
      e?.preventDefault();
      if (isBlocked) return;
      const q = search.trim().toLowerCase();
      if (!q) return;

      const exact = catalog.find(
        (p) => p.barcode?.toLowerCase() === q || p.sku.toLowerCase() === q,
      );
      if (exact) {
        onAddProduct(exact);
        setSearch("");
        return;
      }

      if (filteredCatalog.length === 1) {
        onAddProduct(filteredCatalog[0]);
        setSearch("");
        return;
      }

      notify.info(`Tidak ada SKU/barcode tepat cocok untuk "${search.trim()}"`);
    },
    [catalog, filteredCatalog, isBlocked, onAddProduct, search, setSearch],
  );

  useEffect(() => {
    if (!regSearch) return;
    regSearch.registerSubmitHandler(() => handleBarcodeSubmit());
    return () => regSearch.registerSubmitHandler(null);
  }, [handleBarcodeSubmit, regSearch]);

  return {
    search,
    setSearch,
    selectedCategoryId,
    setSelectedCategoryId,
    filteredCatalog,
    hasUncategorizedProducts,
    categoryCounts,
    handleBarcodeSubmit,
  };
}
