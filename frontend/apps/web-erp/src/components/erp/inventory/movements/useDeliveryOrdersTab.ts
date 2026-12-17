"use client";

import type { CreditNoteDto, DeliveryOrderDto } from "@japra/api-contract";
import { useCallback, useMemo, useState } from "react";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import type { StatusLabelOption } from "@/components/erp/shared/hooks/useErpListFilter";
import { useErpServerListFilter } from "@/components/erp/shared/hooks/useErpServerListFilter";
import { useOverlayTarget } from "@/components/erp/shared/overlays/ErpOverlay";
import {
  fetchCreditNotes,
  fetchDeliveryOrders,
  fetchSalesOrders,
} from "@/lib/workspace/workspaceClient";
import {
  DELIVERY_ORDER_SORT_DEFAULT_DIRS,
  type DeliveryOrderSortKey,
} from "../delivery-orders/deliveryOrderUtils";

export type DeliveryOrderStatusFilter = "ALL" | "DISPATCHED" | "PARTIAL" | "HOLD";

const DO_STATUS_FILTERS: ReadonlyArray<StatusLabelOption<DeliveryOrderStatusFilter>> = [
  { key: "ALL", label: "All" },
  { key: "DISPATCHED", label: "Dispatched" },
  { key: "PARTIAL", label: "Partial" },
  { key: "HOLD", label: "Hold (OOS)" },
];

interface UseDeliveryOrdersTabParams {
  tab: "movements" | "delivery-orders";
  branchParam: string | undefined;
  initialDispatchedDoNumber: string | null;
  handleApiError: (data: unknown, fallback: string) => void;
  clearRedirectBanner: () => void;
}

export function useDeliveryOrdersTab({
  tab,
  branchParam,
  initialDispatchedDoNumber,
  handleApiError,
  clearRedirectBanner,
}: UseDeliveryOrdersTabParams) {
  const [deliveryOrders, setDeliveryOrders] = useState<DeliveryOrderDto[]>([]);
  const [deliverableCount, setDeliverableCount] = useState(0);
  const [pendingReturnNotes, setPendingReturnNotes] = useState<CreditNoteDto[]>([]);
  const [dispatchedDoNumber, setDispatchedDoNumber] = useState<string | null>(
    initialDispatchedDoNumber,
  );

  const logisticsTarget = useOverlayTarget<DeliveryOrderDto>();
  const printTarget = useOverlayTarget<DeliveryOrderDto>();

  const doFilter = useErpServerListFilter<DeliveryOrderStatusFilter, DeliveryOrderSortKey>(
    DO_STATUS_FILTERS,
    {
      branchKey: branchParam,
      defaultSortKey: "dispatched_at",
      defaultSortDir: "desc",
      defaultSortDirs: DELIVERY_ORDER_SORT_DEFAULT_DIRS,
    },
  );
  const {
    setPaginationMeta: setDoPaginationMeta,
    setStatusCounts: setDoStatusCounts,
    setSearch: setDoSearch,
  } = doFilter;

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

  const { loading: loadingDeliveryOrders, reload: reloadDeliveryOrders } =
    useErpAsyncLoad(loadDeliveryOrders);
  const { reload: reloadDeliveryAuxData } = useErpAsyncLoad(loadDeliveryAuxData);

  function handleDoSearchChange(nextValue: string) {
    clearRedirectBanner();
    setDispatchedDoNumber(null);
    setDoSearch(nextValue);
  }

  function dismissDispatchedBanner() {
    clearRedirectBanner();
    setDispatchedDoNumber(null);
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

  return {
    deliveryOrders,
    deliverableCount,
    pendingReturnNotes,
    doFilter,
    loadingDeliveryOrders,
    reloadDeliveryOrders,
    reloadDeliveryAuxData,
    logisticsTarget,
    printTarget,
    dispatchedDoNumber,
    setDispatchedDoNumber,
    recentlyDispatchedOrder,
    showDispatchedShortcut,
    handleDoSearchChange,
    dismissDispatchedBanner,
  };
}
