"use client";

import type {
  CreditNoteDto,
  DeliveryOrderDto,
  PaginationMetaDto,
  ProductDto,
  StockMovementDto,
} from "@japra/api-contract";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { type StatusLabelOption } from "@/components/erp/shared/hooks/useErpListFilter";
import { useErpPagination } from "@/components/erp/shared/hooks/useErpPagination";
import { createCreatedRedirectBannerBuilder } from "@/components/erp/shared/hooks/useErpRedirectBanner";
import { useErpServerListFilter } from "@/components/erp/shared/hooks/useErpServerListFilter";
import { useErpSort } from "@/components/erp/shared/hooks/useErpSort";
import { useErpWorkspaceWithRedirect } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import { useOverlayTarget } from "@/components/erp/shared/overlays/ErpOverlay";
import {
  downloadDeliveryOrderPdf,
  fetchCreditNotes,
  fetchDeliveryOrders,
  fetchInventoryProducts,
  fetchSalesOrders,
  fetchStockMovements,
  receiveSalesReturn,
  updateDeliveryOrderLogistics,
} from "@/lib/workspace/workspaceClient";
import type { DeliveryOrderLogisticsPayload } from "../delivery-orders/DeliveryOrderLogisticsModal";
import {
  DELIVERY_ORDER_SORT_DEFAULT_DIRS,
  type DeliveryOrderSortKey,
} from "../delivery-orders/deliveryOrderUtils";
import {
  MOVEMENT_SORT_DEFAULT_DIRS,
  type MovementSortKey,
} from "./MovementsTable";

export type DeliveryOrderStatusFilter = "ALL" | "DISPATCHED" | "PARTIAL" | "HOLD";

const DO_STATUS_FILTERS: ReadonlyArray<StatusLabelOption<DeliveryOrderStatusFilter>> = [
  { key: "ALL", label: "All" },
  { key: "DISPATCHED", label: "Dispatched" },
  { key: "PARTIAL", label: "Partial" },
  { key: "HOLD", label: "Hold (OOS)" },
];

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
  const [deliveryOrders, setDeliveryOrders] = useState<DeliveryOrderDto[]>([]);
  const [deliverableCount, setDeliverableCount] = useState(0);
  const [pendingReturnNotes, setPendingReturnNotes] = useState<CreditNoteDto[]>([]);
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

  const doFilter = useErpServerListFilter<DeliveryOrderStatusFilter, DeliveryOrderSortKey>(
    DO_STATUS_FILTERS,
    {
      branchKey: branchParam,
      defaultSortKey: "dispatched_at",
      defaultSortDir: "desc",
      defaultSortDirs: DELIVERY_ORDER_SORT_DEFAULT_DIRS,
    },
  );
  const { setPaginationMeta: setDoPaginationMeta, setStatusCounts: setDoStatusCounts } = doFilter;

  const canDispatch = canOperationalMutate(context, "inventory.dispatch_outbound");
  const canReceiveReturn = canOperationalMutate(context, "inventory.receive_stock");
  const logisticsTarget = useOverlayTarget<DeliveryOrderDto>();
  const printTarget = useOverlayTarget<DeliveryOrderDto>();
  const [dispatchedDoNumber, setDispatchedDoNumber] = useState<string | null>(
    () => searchParams.get("dispatched")?.trim() || null,
  );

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

  const loadDeliveryOrders = useCallback(
    async (isCurrent: () => boolean) => {
      const doRes = await fetchDeliveryOrders({
        branch_id: branchParam,
        q: doFilter.debouncedSearch || undefined,
        status: doFilter.statusFilter,
        page: doFilter.page,
        per_page: doFilter.perPage,
        sort: doFilter.sortKey,
        dir: doFilter.sortDir,
      });
      if (!isCurrent()) return;
      if (doRes.ok && doRes.data) {
        setDeliveryOrders(doRes.data.data);
        setDoPaginationMeta(doRes.data.pagination ?? null);
        setDoStatusCounts(doRes.data.status_counts ?? null);
      } else {
        handleApiError(doRes.data, "Failed to load delivery orders.");
      }
    },
    [
      branchParam,
      doFilter.debouncedSearch,
      doFilter.statusFilter,
      doFilter.page,
      doFilter.perPage,
      doFilter.sortKey,
      doFilter.sortDir,
      setDoPaginationMeta,
      setDoStatusCounts,
      handleApiError,
    ],
  );

  const loadDeliveryAuxData = useCallback(
    async (isCurrent: () => boolean) => {
      const [soRes, cnRes] = await Promise.all([
        fetchSalesOrders({ branch_id: branchParam, deliverable_only: true }),
        fetchCreditNotes(branchParam),
      ]);
      if (!isCurrent()) return;
      if (soRes.ok && soRes.data) setDeliverableCount(soRes.data.data.length);
      if (cnRes.ok && cnRes.data) {
        setPendingReturnNotes(
          cnRes.data.data.filter((c) => c.status === "APPROVED" && !c.return_received_at),
        );
      }
    },
    [branchParam],
  );

  useErpAsyncLoad(loadProducts);
  const { loading: loadingMovements, reload: reloadMovements } = useErpAsyncLoad(loadMovements);
  const { loading: loadingDeliveryOrders, reload: reloadDeliveryOrders } =
    useErpAsyncLoad(loadDeliveryOrders);
  const { reload: reloadDeliveryAuxData } = useErpAsyncLoad(loadDeliveryAuxData);

  function handleTabChange(nextTab: "movements" | "delivery-orders") {
    clearRedirectBanner();
    setDispatchedDoNumber(null);
    router.replace(
      nextTab === "delivery-orders"
        ? "/inventory/movements?tab=delivery-orders"
        : "/inventory/movements",
      { scroll: false },
    );
  }

  const { setSearch: setDoSearch } = doFilter;

  function handleDoSearchChange(nextValue: string) {
    clearRedirectBanner();
    setDispatchedDoNumber(null);
    setDoSearch(nextValue);
  }

  function dismissDispatchedBanner() {
    clearRedirectBanner();
    setDispatchedDoNumber(null);
  }

  async function handleReceiveReturn(creditNoteId: string) {
    await runMutation(() => receiveSalesReturn(creditNoteId), {
      errorFallback: "Failed to receive physical sales return.",
      successNotice:
        "Sales return physical inventory restored and Inventory/COGS GL posted.",
      onSuccess: async () => {
        await Promise.all([reloadMovements(), reloadDeliveryOrders(), reloadDeliveryAuxData()]);
      },
    });
  }

  async function handleUpdateLogistics(
    order: DeliveryOrderDto,
    payload: DeliveryOrderLogisticsPayload,
  ) {
    await runMutation(() => updateDeliveryOrderLogistics(order.id, payload), {
      errorFallback: "Failed to update delivery order logistics.",
      successNotice: `Logistics updated for ${order.do_number}.`,
      onSuccess: async () => {
        logisticsTarget.close();
        await reloadDeliveryOrders();
      },
    });
  }

  async function handleDownloadDoPdf(order: DeliveryOrderDto) {
    const res = await downloadDeliveryOrderPdf(order.id, `${order.do_number}.pdf`, "a4");
    if (!res.ok) {
      feedback.setErrorMessage(res.error ?? "Failed to download the Delivery Order PDF.");
    }
  }

  const recentlyDispatchedOrder = useMemo(
    () =>
      dispatchedDoNumber
        ? (deliveryOrders.find((o) => o.do_number === dispatchedDoNumber) ?? null)
        : null,
    [deliveryOrders, dispatchedDoNumber],
  );
  const showDispatchedShortcut =
    tab === "delivery-orders" && Boolean(dispatchedDoNumber);

  const isMovementsFiltered = Boolean(branchFilter || productId || movementType);

  return {
    tab,
    feedback,
    activeNotice:
      feedback.notice ??
      (!showDispatchedShortcut && redirectBanner?.kind === "notice"
        ? redirectBanner.text
        : null),
    dispatchedDoNumber,
    recentlyDispatchedOrder,
    showDispatchedShortcut,
    dismissDispatchedBanner,
    loading: tab === "movements" ? loadingMovements : loadingDeliveryOrders,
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
    deliveryOrders,
    deliverableCount,
    pendingReturnNotes,
    movementType,
    setMovementType,
    productId,
    setProductId,
    branchFilter,
    setBranchFilter,
    doFilter,
    handleDoSearchChange,
    canDispatch,
    canReceiveReturn,
    logisticsTarget,
    printTarget,
    handleTabChange,
    handleReceiveReturn,
    handleUpdateLogistics,
    handleDownloadDoPdf,
  };
}
