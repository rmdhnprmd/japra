"use client";

import type { CreditNoteDto, DeliveryOrderDto, StockMovementDto } from "@japra/api-contract";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useState } from "react";
import { canOperationalMutate } from "@/components/erp/shared/erpPermissions";
import { useErpAsyncLoad } from "@/components/erp/shared/useErpAsyncLoad";
import { createCreatedRedirectBannerBuilder } from "@/components/erp/shared/useErpRedirectBanner";
import { useErpWorkspaceWithRedirect } from "@/components/erp/shared/useErpWorkspaceBootstrap";
import {
  fetchCreditNotes,
  fetchDeliveryOrders,
  fetchSalesOrders,
  fetchStockMovements,
  receiveSalesReturn,
} from "@/lib/workspace/workspaceClient";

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
  const [deliveryOrders, setDeliveryOrders] = useState<DeliveryOrderDto[]>([]);
  const [deliverableCount, setDeliverableCount] = useState(0);
  const [pendingReturnNotes, setPendingReturnNotes] = useState<CreditNoteDto[]>([]);
  const [movementType, setMovementType] = useState("");
  const [doSearch, setDoSearch] = useState("");

  const canDispatch = canOperationalMutate(context, "inventory.dispatch_outbound");
  const canReceiveReturn = canOperationalMutate(context, "inventory.receive_stock");

  const loadMovements = useCallback(
    async (isCurrent: () => boolean) => {
      const movRes = await fetchStockMovements({
        branch_id: branchParam,
        movement_type: movementType || undefined,
      });
      if (!isCurrent()) return;
      if (movRes.ok && movRes.data) setMovements(movRes.data.data);
      else handleApiError(movRes.data, "Failed to load stock movements.");
    },
    [branchParam, movementType, handleApiError],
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
    deliveryOrders,
    deliverableCount,
    pendingReturnNotes,
    movementType,
    setMovementType,
    doSearch,
    handleDoSearchChange,
    canDispatch,
    canReceiveReturn,
    handleTabChange,
    handleReceiveReturn,
  };
}
