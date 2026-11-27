"use client";

import type {
  CreditNoteDto,
  DeliveryOrderDto,
  StockMovementDto,
} from "@japra/api-contract";
import { Plus } from "lucide-react";
import Link from "next/link";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { DeliveryOrdersPanel } from "@/components/erp/inventory/DeliveryOrdersPanel";
import { InventorySubNav } from "@/components/erp/inventory/InventorySubNav";
import { MovementsTable } from "@/components/erp/inventory/MovementsTable";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ErpFeedbackAlerts";
import { ErpPageHeader } from "@/components/erp/shared/ErpPageHeader";
import { ErpRouteGuard } from "@/components/erp/shared/ErpRouteGuard";
import { ErpTabBar } from "@/components/erp/shared/ErpTabBar";
import { canOperationalMutate } from "@/components/erp/shared/erpPermissions";
import { useErpFeedback } from "@/components/erp/shared/useErpFeedback";
import {
  fetchCreditNotes,
  fetchDeliveryOrders,
  fetchSalesOrders,
  fetchStockMovements,
  receiveSalesReturn,
} from "@/lib/workspace/workspaceClient";

function buildRedirectNotice(searchParams: URLSearchParams): string | null {
  const dispatched = searchParams.get("dispatched");
  if (!dispatched) return null;
  return `Delivery Order ${dispatched} dispatched.`;
}

function InventoryMovementsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tab: "movements" | "delivery-orders" =
    searchParams.get("tab") === "delivery-orders" ? "delivery-orders" : "movements";

  const { context, selectedScope } = useWorkspaceContext();
  const feedback = useErpFeedback();
  const { handleApiError } = feedback;

  const [redirectNotice, setRedirectNotice] = useState(() => buildRedirectNotice(searchParams));
  const [movements, setMovements] = useState<StockMovementDto[]>([]);
  const [deliveryOrders, setDeliveryOrders] = useState<DeliveryOrderDto[]>([]);
  const [deliverableCount, setDeliverableCount] = useState(0);
  const [pendingReturnNotes, setPendingReturnNotes] = useState<CreditNoteDto[]>([]);
  const [movementType, setMovementType] = useState("");
  const [doSearch, setDoSearch] = useState("");
  const [loadingMovements, setLoadingMovements] = useState(true);
  const [loadingDeliveryOrders, setLoadingDeliveryOrders] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const branchParam = selectedScope === "ALL" ? undefined : selectedScope;
  const canDispatch = canOperationalMutate(context, "inventory.dispatch_outbound");
  const canReceiveReturn = canOperationalMutate(context, "inventory.receive_stock");
  const loading = loadingMovements || loadingDeliveryOrders;

  useEffect(() => {
    if (searchParams.has("dispatched")) {
      const targetTab = searchParams.get("tab") === "delivery-orders" ? "?tab=delivery-orders" : "";
      router.replace(`/inventory/movements${targetTab}`, { scroll: false });
    }
  }, [router, searchParams]);

  const reloadAll = useCallback(async () => {
    const [movRes, doRes, soRes, cnRes] = await Promise.all([
      fetchStockMovements({ branch_id: branchParam, movement_type: movementType || undefined }),
      fetchDeliveryOrders(branchParam),
      fetchSalesOrders({ branch_id: branchParam, deliverable_only: true }),
      fetchCreditNotes(branchParam),
    ]);
    if (movRes.ok && movRes.data) setMovements(movRes.data.data);
    else handleApiError(movRes.data, "Failed to load stock movements.");
    if (doRes.ok && doRes.data) setDeliveryOrders(doRes.data.data);
    if (soRes.ok && soRes.data) setDeliverableCount(soRes.data.data.length);
    if (cnRes.ok && cnRes.data) {
      setPendingReturnNotes(cnRes.data.data.filter((c) => c.status === "APPROVED" && !c.return_received_at));
    }
    setLoadingMovements(false);
    setLoadingDeliveryOrders(false);
  }, [branchParam, movementType, handleApiError]);

  useEffect(() => {
    let active = true;
    fetchStockMovements({ branch_id: branchParam, movement_type: movementType || undefined }).then((movRes) => {
      if (!active) return;
      if (movRes.ok && movRes.data) setMovements(movRes.data.data);
      else handleApiError(movRes.data, "Failed to load stock movements.");
      setLoadingMovements(false);
    });
    return () => {
      active = false;
    };
  }, [branchParam, movementType, handleApiError]);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchDeliveryOrders(branchParam),
      fetchSalesOrders({ branch_id: branchParam, deliverable_only: true }),
      fetchCreditNotes(branchParam),
    ]).then(([doRes, soRes, cnRes]) => {
      if (!active) return;
      if (doRes.ok && doRes.data) setDeliveryOrders(doRes.data.data);
      if (soRes.ok && soRes.data) setDeliverableCount(soRes.data.data.length);
      if (cnRes.ok && cnRes.data) {
        setPendingReturnNotes(cnRes.data.data.filter((c) => c.status === "APPROVED" && !c.return_received_at));
      }
      setLoadingDeliveryOrders(false);
    });
    return () => {
      active = false;
    };
  }, [branchParam]);

  function handleTabChange(nextTab: "movements" | "delivery-orders") {
    setRedirectNotice(null);
    router.replace(
      nextTab === "delivery-orders" ? "/inventory/movements?tab=delivery-orders" : "/inventory/movements",
      { scroll: false },
    );
  }

  async function handleReceiveReturn(creditNoteId: string) {
    feedback.clearFeedback();
    setRedirectNotice(null);
    setSubmitting(true);
    const res = await receiveSalesReturn(creditNoteId);
    setSubmitting(false);
    if (!res.ok) {
      feedback.handleApiError(res.data, "Failed to receive physical sales return.");
      return;
    }
    feedback.setNotice("Sales return physical inventory restored and Inventory/COGS GL posted.");
    await reloadAll();
  }

  const activeNotice = feedback.notice ?? redirectNotice;

  return (
    <div className="space-y-5">
      <ErpPageHeader
        eyebrow="Inventory Ledger & Outbound Fulfillment"
        title="Stock Movements & Outbound Delivery Orders"
        description="Immutable stock ledger, Outbound Delivery Order (DO) dispatch with OOS handling, and Credit Note physical return receipts."
        actions={
          tab === "movements" ? (
            <select
              id="inventory-movement-type"
              name="movement_type"
              aria-label="Filter stock movements by type"
              value={movementType}
              onChange={(e) => setMovementType(e.target.value)}
              className="min-h-9 rounded-lg border border-line-strong bg-surface px-3 py-1.5 text-xs text-ink"
            >
              <option value="">All movement types</option>
              <option value="GRN">GRN (Goods Received)</option>
              <option value="GRN_REVERSAL">GRN_REVERSAL (GRN Reversal)</option>
              <option value="SALES_DO">SALES_DO (Outbound DO)</option>
              <option value="SALES_RETURN">SALES_RETURN (Return Receipt)</option>
              <option value="POS_SALE">POS_SALE (POS Sale)</option>
              <option value="POS_VOID">POS_VOID (POS Void)</option>
              <option value="POS_REFUND">POS_REFUND (POS Refund)</option>
              <option value="OPNAME_ADJ">Stock Count Adjustment</option>
              <option value="TRANSFER_OUT">Transfer Out</option>
              <option value="TRANSFER_IN">Transfer In</option>
              <option value="OPENING_BALANCE">Opening Balance</option>
            </select>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <input
                id="inventory-do-search"
                name="do_search"
                aria-label="Filter delivery orders by DO, SO, customer, or SKU"
                type="search"
                autoComplete="off"
                value={doSearch}
                onChange={(e) => {
                  setRedirectNotice(null);
                  setDoSearch(e.target.value);
                }}
                placeholder="Filter DO / SO / customer / SKU..."
                className="min-h-9 w-64 max-w-full rounded-lg border border-line-strong bg-surface px-3 py-1.5 text-xs text-ink sm:w-72"
              />
              {canDispatch ? (
                <Link
                  href="/inventory/movements/delivery-orders/create"
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-accent-ink transition hover:opacity-90"
                >
                  <Plus className="size-3.5" aria-hidden />
                  <span>Dispatch Delivery Order</span>
                </Link>
              ) : null}
            </div>
          )
        }
      />

      <InventorySubNav />

      <ErpTabBar
        ariaLabel="Inventory movements sections"
        activeKey={tab}
        onChange={handleTabChange}
        items={[
          { key: "movements", label: "Stock Ledger Movements" },
          {
            key: "delivery-orders",
            label: "Outbound Delivery Orders & Returns",
            count: deliverableCount,
          },
        ]}
      />

      <ErpFeedbackAlerts
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        errorMessage={feedback.errorMessage}
        notice={activeNotice}
      />

      {loading ? (
        <div className="rounded-2xl border border-line bg-surface p-8 text-center text-xs text-muted">
          Loading movements &amp; delivery orders...
        </div>
      ) : tab === "movements" ? (
        <MovementsTable movements={movements} />
      ) : (
        <DeliveryOrdersPanel
          deliveryOrders={deliveryOrders}
          pendingReturnNotes={pendingReturnNotes}
          search={doSearch}
          canReceiveReturn={canReceiveReturn}
          submitting={submitting}
          onReceiveReturn={handleReceiveReturn}
        />
      )}
    </div>
  );
}

export default function InventoryMovementsPage() {
  return (
    <ErpRouteGuard requireOperationSubItem={{ operationKey: "inventory", subKey: "inventory-movements" }}>
      <Suspense fallback={<div className="rounded-2xl border border-line bg-surface p-8 text-center text-xs text-muted">Loading...</div>}>
        <InventoryMovementsContent />
      </Suspense>
    </ErpRouteGuard>
  );
}
