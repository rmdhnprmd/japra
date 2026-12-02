"use client";

import type { CreditNoteDto, DeliveryOrderDto, ProductDto, StockMovementDto } from "@japra/api-contract";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import {
  useErpListFilter,
  type StatusLabelOption,
} from "@/components/erp/shared/hooks/useErpListFilter";
import { createCreatedRedirectBannerBuilder } from "@/components/erp/shared/hooks/useErpRedirectBanner";
import { useErpWorkspaceWithRedirect } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import {
  fetchCreditNotes,
  fetchDeliveryOrders,
  fetchInventoryProducts,
  fetchSalesOrders,
  fetchStockMovements,
  receiveSalesReturn,
} from "@/lib/workspace/workspaceClient";

export type DeliveryOrderStatusFilter = "ALL" | "DISPATCHED" | "PARTIAL" | "HOLD";

const DO_STATUS_FILTERS: ReadonlyArray<StatusLabelOption<DeliveryOrderStatusFilter>> = [
  { key: "ALL", label: "All" },
  { key: "DISPATCHED", label: "Dispatched" },
  { key: "PARTIAL", label: "Partial" },
  { key: "HOLD", label: "Hold (OOS)" },
];

function matchesDeliveryOrderStatus(
  doItem: DeliveryOrderDto,
  filter: DeliveryOrderStatusFilter,
): boolean {
  switch (filter) {
    case "ALL":
      return true;
    case "DISPATCHED":
      return doItem.status === "DISPATCHED";
    case "PARTIAL":
      return doItem.status === "PARTIAL" || doItem.status === "PARTIAL_ON_HOLD";
    case "HOLD":
      return doItem.status === "HOLD_OOS_CONFLICT";
  }
}

function matchesDeliveryOrderSearch(doItem: DeliveryOrderDto, query: string): boolean {
  if (doItem.do_number.toLowerCase().includes(query)) return true;
  if ((doItem.so_number ?? "").toLowerCase().includes(query)) return true;
  if ((doItem.customer_name ?? "").toLowerCase().includes(query)) return true;
  if ((doItem.branch_name ?? "").toLowerCase().includes(query)) return true;
  if ((doItem.courier_name ?? "").toLowerCase().includes(query)) return true;
  if ((doItem.tracking_number ?? "").toLowerCase().includes(query)) return true;
  return doItem.lines.some(
    (line) =>
      (line.sku ?? "").toLowerCase().includes(query) ||
      (line.product_name ?? "").toLowerCase().includes(query),
  );
}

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
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [deliveryOrders, setDeliveryOrders] = useState<DeliveryOrderDto[]>([]);
  const [deliverableCount, setDeliverableCount] = useState(0);
  const [pendingReturnNotes, setPendingReturnNotes] = useState<CreditNoteDto[]>([]);
  const [movementType, setMovementType] = useState("");
  const [productId, setProductId] = useState("");
  const [branchFilter, setBranchFilter] = useState("");

  const branches = useMemo(
    () => context?.organization.business_units.flatMap((bu) => bu.branches) ?? [],
    [context],
  );
  const effectiveBranchId = branchFilter === "ALL" ? undefined : branchFilter || branchParam;
  const doFilter = useErpListFilter(
    deliveryOrders,
    DO_STATUS_FILTERS,
    matchesDeliveryOrderSearch,
    { matchesStatus: matchesDeliveryOrderStatus },
  );

  const canDispatch = canOperationalMutate(context, "inventory.dispatch_outbound");
  const canReceiveReturn = canOperationalMutate(context, "inventory.receive_stock");

  const loadMovements = useCallback(
    async (isCurrent: () => boolean) => {
      const [movRes, prodRes] = await Promise.all([
        fetchStockMovements({
          branch_id: effectiveBranchId,
          product_id: productId || undefined,
          movement_type: movementType || undefined,
        }),
        fetchInventoryProducts({ branch_id: effectiveBranchId }),
      ]);
      if (!isCurrent()) return;
      if (movRes.ok && movRes.data) setMovements(movRes.data.data);
      else handleApiError(movRes.data, "Failed to load stock movements.");
      if (prodRes.ok && prodRes.data) setProducts(prodRes.data.data);
    },
    [effectiveBranchId, productId, movementType, handleApiError],
  );

  const loadDeliveryData = useCallback(
    async (isCurrent: () => boolean) => {
      const [doRes, soRes, cnRes] = await Promise.all([
        fetchDeliveryOrders(branchParam),
        fetchSalesOrders({ branch_id: branchParam, deliverable_only: true }),
        fetchCreditNotes(branchParam),
      ]);
      if (!isCurrent()) return;
      if (doRes.ok && doRes.data) setDeliveryOrders(doRes.data.data);
      if (soRes.ok && soRes.data) setDeliverableCount(soRes.data.data.length);
      if (cnRes.ok && cnRes.data) {
        setPendingReturnNotes(
          cnRes.data.data.filter((c) => c.status === "APPROVED" && !c.return_received_at),
        );
      }
    },
    [branchParam],
  );

  const { loading: loadingMovements, reload: reloadMovements } = useErpAsyncLoad(loadMovements);
  const { loading: loadingDeliveryOrders, reload: reloadDeliveryData } =
    useErpAsyncLoad(loadDeliveryData);

  function handleTabChange(nextTab: "movements" | "delivery-orders") {
    clearRedirectBanner();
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
    setDoSearch(nextValue);
  }

  async function handleReceiveReturn(creditNoteId: string) {
    await runMutation(() => receiveSalesReturn(creditNoteId), {
      errorFallback: "Failed to receive physical sales return.",
      successNotice:
        "Sales return physical inventory restored and Inventory/COGS GL posted.",
      onSuccess: async () => {
        await Promise.all([reloadMovements(), reloadDeliveryData()]);
      },
    });
  }

  return {
    tab,
    feedback,
    activeNotice:
      feedback.notice ?? (redirectBanner?.kind === "notice" ? redirectBanner.text : null),
    loading: loadingMovements || loadingDeliveryOrders,
    submitting,
    movements,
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
    handleTabChange,
    handleReceiveReturn,
  };
}
