"use client";

import type { PaginationMetaDto, ProductDto, StockMovementDto } from "@japra/api-contract";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpPagination } from "@/components/erp/shared/hooks/useErpPagination";
import { createCreatedRedirectBannerBuilder } from "@/components/erp/shared/hooks/useErpRedirectBanner";
import { useErpSort } from "@/components/erp/shared/hooks/useErpSort";
import { useErpWorkspaceWithRedirect } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import {
  fetchInventoryProducts,
  fetchStockMovements,
} from "@/lib/workspace/workspaceClient";
import {
  MOVEMENT_SORT_DEFAULT_DIRS,
  type MovementSortKey,
} from "./MovementsTable";
import {
  type DeliveryOrderStatusFilter,
  useDeliveryOrdersTab,
} from "./useDeliveryOrdersTab";
import { useMovementsActions } from "./useMovementsActions";

export type { DeliveryOrderStatusFilter };

const REDIRECT_KEYS = ["dispatched"] as const;
const buildRedirectBanner = createCreatedRedirectBannerBuilder(
  (dispatched) => `Delivery Order ${dispatched} dispatched.`,
  "dispatched",
);

function resolveCleanHref(searchParams: URLSearchParams): string {
  const targetTab =
    searchParams.get("tab") === "delivery-orders" ? "?tab=delivery-orders" : "";
  return `/inventory/movements${targetTab}`;
}

export function useMovementsWorkspace() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tab: "movements" | "delivery-orders" =
    searchParams.get("tab") === "delivery-orders" ? "delivery-orders" : "movements";

  const {
    context,
    branchParam,
    feedback,
    submitting,
    runMutation,
    redirectBanner,
    clearRedirectBanner,
  } = useErpWorkspaceWithRedirect({
    redirect: {
      buildBanner: buildRedirectBanner,
      keysToStrip: REDIRECT_KEYS,
      resolveCleanHref,
    },
  });
  const { handleApiError } = feedback;

  const [movements, setMovements] = useState<StockMovementDto[]>([]);
  const [movementsPagination, setMovementsPagination] =
    useState<PaginationMetaDto | null>(null);
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [movementType, setMovementTypeState] = useState("");
  const [productId, setProductIdState] = useState("");
  const [branchFilter, setBranchFilterState] = useState("");

  const { page, perPage, setPage, setPerPage, resetPage } = useErpPagination();
  const { sortKey, sortDir, toggleSort } = useErpSort<MovementSortKey>({
    defaultKey: "occurred_at",
    defaultDir: "desc",
    defaultDirs: MOVEMENT_SORT_DEFAULT_DIRS,
    onChange: resetPage,
  });

  const branches = useMemo(
    () => context?.organization.business_units.flatMap((bu) => bu.branches) ?? [],
    [context],
  );
  const effectiveBranchId = branchFilter === "ALL" ? undefined : branchFilter || branchParam;

  useEffect(() => {
    resetPage();
  }, [effectiveBranchId, resetPage]);

  const setMovementType = useCallback(
    (next: string) => {
      setMovementTypeState(next);
      resetPage();
    },
    [resetPage],
  );

  const setProductId = useCallback(
    (next: string) => {
      setProductIdState(next);
      resetPage();
    },
    [resetPage],
  );

  const setBranchFilter = useCallback(
    (next: string) => {
      setBranchFilterState(next);
      resetPage();
    },
    [resetPage],
  );

  const canDispatch = canOperationalMutate(context, "inventory.dispatch_outbound");
  const canReceiveReturn = canOperationalMutate(context, "inventory.receive_stock");

  const loadProducts = useCallback(
    async (isCurrent: () => boolean) => {
      const prodRes = await fetchInventoryProducts({ branch_id: effectiveBranchId });
      if (!isCurrent()) return;
      if (prodRes.ok && prodRes.data) setProducts(prodRes.data.data);
    },
    [effectiveBranchId],
  );

  const loadMovements = useCallback(
    async (isCurrent: () => boolean) => {
      const movRes = await fetchStockMovements({
        branch_id: effectiveBranchId,
        product_id: productId || undefined,
        movement_type: movementType || undefined,
        page,
        per_page: perPage,
        sort: sortKey,
        dir: sortDir,
      });
      if (!isCurrent()) return;
      if (movRes.ok && movRes.data) {
        setMovements(movRes.data.data);
        setMovementsPagination(movRes.data.pagination ?? null);
      } else {
        handleApiError(movRes.data, "Failed to load stock movements.");
      }
    },
    [effectiveBranchId, productId, movementType, page, perPage, sortKey, sortDir, handleApiError],
  );

  useErpAsyncLoad(loadProducts);
  const { loading: loadingMovements, reload: reloadMovements } = useErpAsyncLoad(loadMovements);

  const deliveryTab = useDeliveryOrdersTab({
    tab,
    branchParam,
    initialDispatchedDoNumber: searchParams.get("dispatched")?.trim() || null,
    handleApiError,
    clearRedirectBanner,
  });

  const { reloadDeliveryOrders, reloadDeliveryAuxData } = deliveryTab;
  const reload = useCallback(() => {
    if (tab === "movements") {
      return reloadMovements();
    }
    return Promise.all([reloadDeliveryOrders(), reloadDeliveryAuxData()]);
  }, [tab, reloadMovements, reloadDeliveryOrders, reloadDeliveryAuxData]);

  function handleTabChange(nextTab: "movements" | "delivery-orders") {
    clearRedirectBanner();
    deliveryTab.setDispatchedDoNumber(null);
    router.replace(
      nextTab === "delivery-orders"
        ? "/inventory/movements?tab=delivery-orders"
        : "/inventory/movements",
      { scroll: false },
    );
  }

  const actions = useMovementsActions({
    tab,
    branchParam,
    effectiveBranchId,
    productId,
    movementType,
    sortKey,
    sortDir,
    doSearch: deliveryTab.doFilter.debouncedSearch,
    doStatusFilter: deliveryTab.doFilter.statusFilter,
    doSortKey: deliveryTab.doFilter.sortKey,
    doSortDir: deliveryTab.doFilter.sortDir,
    runMutation,
    setErrorMessage: feedback.setErrorMessage,
    closeLogistics: deliveryTab.logisticsTarget.close,
    reloadMovements,
    reloadDeliveryOrders: deliveryTab.reloadDeliveryOrders,
    reloadDeliveryAuxData: deliveryTab.reloadDeliveryAuxData,
  });

  const isMovementsFiltered = Boolean(branchFilter || productId || movementType);

  return {
    tab,
    feedback,
    activeNotice:
      feedback.notice ??
      (!deliveryTab.showDispatchedShortcut && redirectBanner?.kind === "notice"
        ? redirectBanner.text
        : null),
    dispatchedDoNumber: deliveryTab.dispatchedDoNumber,
    recentlyDispatchedOrder: deliveryTab.recentlyDispatchedOrder,
    showDispatchedShortcut: deliveryTab.showDispatchedShortcut,
    dismissDispatchedBanner: deliveryTab.dismissDispatchedBanner,
    loading: tab === "movements" ? loadingMovements : deliveryTab.loadingDeliveryOrders,
    reload,
    submitting,
    movements,
    movementsPagination,
    setMovementsPage: setPage,
    setMovementsPerPage: setPerPage,
    sortKey,
    sortDir,
    toggleSort,
    isMovementsFiltered,
    products,
    branches,
    deliveryOrders: deliveryTab.deliveryOrders,
    deliverableCount: deliveryTab.deliverableCount,
    pendingReturnNotes: deliveryTab.pendingReturnNotes,
    movementType,
    setMovementType,
    productId,
    setProductId,
    branchFilter,
    setBranchFilter,
    doFilter: deliveryTab.doFilter,
    handleDoSearchChange: deliveryTab.handleDoSearchChange,
    canDispatch,
    canReceiveReturn,
    logisticsTarget: deliveryTab.logisticsTarget,
    printTarget: deliveryTab.printTarget,
    handleTabChange,
    ...actions,
  };
}
