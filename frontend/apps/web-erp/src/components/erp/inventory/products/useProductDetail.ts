"use client";

import type {
  PaginationMetaDto,
  ProductCategoryDto,
  ProductDto,
  StockMovementDto,
} from "@japra/api-contract";
import { useCallback, useEffect, useState } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { useErpDocumentDetail } from "@/components/erp/shared/documents/useErpDocumentDetail";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpPagination } from "@/components/erp/shared/hooks/useErpPagination";
import { useOverlayTarget } from "@/components/erp/shared/overlays/ErpOverlay";
import {
  canOperationalMutate,
  resolveBranchParam,
} from "@/components/erp/shared/utils/erpPermissions";
import {
  archiveInventoryProduct,
  extractApiErrorMessage,
  fetchInventoryProductDetail,
  fetchProductCategories,
  fetchStockMovements,
  isStructuredBlockPayload,
  restoreInventoryProduct,
} from "@/lib/workspace/workspaceClient";

/**
 * Loads a single product's catalog + branch stock dossier, paginated stock movements,
 * and product categories for quick editing via ProductEditDrawer.
 */
export function useProductDetail(productId: string) {
  const { selectedScope } = useWorkspaceContext();
  const branchParam = resolveBranchParam(selectedScope);

  const fetchDetail = useCallback(
    (id: string) => fetchInventoryProductDetail(id, branchParam),
    [branchParam],
  );

  const detail = useErpDocumentDetail<ProductDto>({
    documentId: productId,
    fetcher: fetchDetail,
    errorFallback: "Failed to load product details.",
  });

  const [movements, setMovements] = useState<StockMovementDto[]>([]);
  const [movementsPagination, setMovementsPagination] =
    useState<PaginationMetaDto | null>(null);
  const {
    page: movementsPage,
    perPage: movementsPerPage,
    setPage: setMovementsPage,
    setPerPage: setMovementsPerPage,
    resetPage: resetMovementsPage,
  } = useErpPagination({ defaultPerPage: 10 });
  const [categories, setCategories] = useState<ProductCategoryDto[]>([]);
  const editTarget = useOverlayTarget<ProductDto>();
  const archiveTarget = useOverlayTarget<ProductDto>();
  const [archiving, setArchiving] = useState(false);
  const [archiveError, setArchiveError] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(false);

  useEffect(() => {
    resetMovementsPage();
  }, [productId, branchParam, resetMovementsPage]);

  const loadMovements = useCallback(
    async (isCurrent: () => boolean) => {
      const res = await fetchStockMovements({
        product_id: productId,
        branch_id: branchParam,
        page: movementsPage,
        per_page: movementsPerPage,
      });
      if (!isCurrent()) return;
      setMovements(res.ok && res.data?.data ? res.data.data : []);
      setMovementsPagination(
        res.ok && res.data?.pagination ? res.data.pagination : null,
      );
    },
    [productId, branchParam, movementsPage, movementsPerPage],
  );

  const loadCategories = useCallback(async (isCurrent: () => boolean) => {
    const res = await fetchProductCategories();
    if (isCurrent() && res.ok && res.data?.data) {
      setCategories(res.data.data);
    }
  }, []);

  const { loading: movementsLoading, reload: reloadMovements } =
    useErpAsyncLoad(loadMovements);
  useErpAsyncLoad(loadCategories);

  const canMutate = canOperationalMutate(
    detail.context,
    "inventory.manage_products",
  );

  function handleProductSaved(updated: ProductDto) {
    detail.setData(updated);
    detail.feedback.setNotice(
      `Updated product ${updated.sku} (${updated.name}).`,
    );
    void fetchProductCategories().then((res) => {
      if (res.ok && res.data?.data) {
        setCategories(res.data.data);
      }
    });
    void detail.reload();
    void reloadMovements();
  }

  const clearArchiveError = useCallback(() => {
    setArchiveError(null);
  }, []);

  async function handleArchiveProduct(targetId: string): Promise<boolean> {
    setArchiving(true);
    setArchiveError(null);
    try {
      const res = await archiveInventoryProduct(targetId, branchParam);
      if (res.ok) {
        const current = detail.data;
        detail.feedback.setNotice(
          current
            ? `Archived product ${current.sku} (${current.name}).`
            : "Product archived.",
        );
        void detail.reload();
        return true;
      }
      if (isStructuredBlockPayload(res.data)) {
        detail.feedback.handleApiError(res.data, "Failed to archive product.");
      }
      setArchiveError(
        extractApiErrorMessage(res.data, "Failed to archive product.", res.status),
      );
      return false;
    } finally {
      setArchiving(false);
    }
  }

  async function handleRestoreProduct(): Promise<void> {
    detail.feedback.clearFeedback();
    setRestoring(true);
    try {
      const res = await restoreInventoryProduct(productId, branchParam);
      if (res.ok && res.data) {
        detail.setData(res.data.data);
        detail.feedback.setNotice(
          `Restored product ${res.data.data.sku} (${res.data.data.name}).`,
        );
        void detail.reload();
      } else {
        detail.feedback.handleApiError(
          res.data,
          "Failed to restore product.",
        );
      }
    } finally {
      setRestoring(false);
    }
  }

  return {
    product: detail.data,
    loading: detail.loading,
    notFound: detail.notFound,
    feedback: detail.feedback,
    reload: detail.reload,
    movements,
    movementsLoading,
    movementsPagination,
    setMovementsPage,
    setMovementsPerPage,
    categories,
    canMutate,
    editTarget,
    archiveTarget,
    archiving,
    archiveError,
    clearArchiveError,
    restoring,
    handleProductSaved,
    handleArchiveProduct,
    handleRestoreProduct,
  };
}
