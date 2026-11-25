"use client";

import type {
  CreditNoteDto,
  DeliveryOrderDto,
  SalesOrderDto,
  StockMovementDto,
} from "@japra/api-contract";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { DeliveryOrdersPanel } from "@/components/erp/inventory/DeliveryOrdersPanel";
import { InventorySubNav } from "@/components/erp/inventory/InventorySubNav";
import { MovementsTable } from "@/components/erp/inventory/MovementsTable";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ErpFeedbackAlerts";
import { ErpPageHeader } from "@/components/erp/shared/ErpPageHeader";
import { useErpFeedback } from "@/components/erp/shared/useErpFeedback";
import {
  dispatchDeliveryOrder,
  fetchCreditNotes,
  fetchDeliveryOrders,
  fetchSalesOrders,
  fetchStockMovements,
  receiveSalesReturn,
} from "@/lib/workspace/workspaceClient";

function InventoryMovementsContent() {
  const searchParams = useSearchParams();
  const initialTab = searchParams.get("tab") === "delivery-orders" ? "delivery-orders" : "movements";

  const { context, selectedScope } = useWorkspaceContext();
  const feedback = useErpFeedback();
  const { handleApiError } = feedback;

  const [tab, setTab] = useState<"movements" | "delivery-orders">(initialTab);
  const [movements, setMovements] = useState<StockMovementDto[]>([]);
  const [deliveryOrders, setDeliveryOrders] = useState<DeliveryOrderDto[]>([]);
  const [deliverableSos, setDeliverableSos] = useState<SalesOrderDto[]>([]);
  const [pendingReturnNotes, setPendingReturnNotes] = useState<CreditNoteDto[]>([]);
  const [movementType, setMovementType] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const branchParam = selectedScope === "ALL" ? undefined : selectedScope;
  const perms = context?.user.permissions ?? [];
  const canDispatch = Boolean(
    context &&
      (!context.user.is_tenant_admin || context.tenant?.status === "TRIAL") &&
      perms.includes("inventory.dispatch_outbound"),
  );
  const canReceiveReturn = Boolean(
    context &&
      (!context.user.is_tenant_admin || context.tenant?.status === "TRIAL") &&
      perms.includes("inventory.receive_stock"),
  );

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
    if (soRes.ok && soRes.data) setDeliverableSos(soRes.data.data);
    if (cnRes.ok && cnRes.data) {
      setPendingReturnNotes(cnRes.data.data.filter((c) => c.status === "APPROVED" && !c.return_received_at));
    }
    setLoading(false);
  }, [branchParam, movementType, handleApiError]);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchStockMovements({ branch_id: branchParam, movement_type: movementType || undefined }),
      fetchDeliveryOrders(branchParam),
      fetchSalesOrders({ branch_id: branchParam, deliverable_only: true }),
      fetchCreditNotes(branchParam),
    ]).then(([movRes, doRes, soRes, cnRes]) => {
      if (!active) return;
      if (movRes.ok && movRes.data) setMovements(movRes.data.data);
      else handleApiError(movRes.data, "Failed to load stock movements.");
      if (doRes.ok && doRes.data) setDeliveryOrders(doRes.data.data);
      if (soRes.ok && soRes.data) setDeliverableSos(soRes.data.data);
      if (cnRes.ok && cnRes.data) {
        setPendingReturnNotes(cnRes.data.data.filter((c) => c.status === "APPROVED" && !c.return_received_at));
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [branchParam, movementType, handleApiError]);

  async function handleDispatch(payload: Parameters<typeof dispatchDeliveryOrder>[0]): Promise<boolean> {
    feedback.clearFeedback();
    setSubmitting(true);
    const res = await dispatchDeliveryOrder({ ...payload, branch_id: branchParam });
    setSubmitting(false);
    if (!res.ok) {
      feedback.handleApiError(res.data, "Failed to dispatch Delivery Order.");
      return false;
    }
    feedback.setNotice(`Delivery Order ${res.data?.data.do_number ?? ""} processed.`);
    await reloadAll();
    return true;
  }

  async function handleReceiveReturn(creditNoteId: string) {
    feedback.clearFeedback();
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

  return (
    <div className="space-y-5">
      <ErpPageHeader
        eyebrow="Inventory Ledger & Outbound Fulfillment"
        title="Stock Movements & Outbound Delivery Orders"
        description="Immutable stock ledger, Outbound Delivery Order (DO) dispatch with OOS handling, and Credit Note physical return receipts."
        actions={
          tab === "movements" ? (
            <select
              value={movementType}
              onChange={(e) => setMovementType(e.target.value)}
              className="rounded-lg border border-line-strong bg-surface px-3 py-1.5 text-xs text-ink"
            >
              <option value="">All movement types</option>
              <option value="GRN">GRN (Goods Received)</option>
              <option value="SALES_DO">SALES_DO (Outbound DO)</option>
              <option value="SALES_RETURN">SALES_RETURN (Return Receipt)</option>
              <option value="OPNAME_ADJ">Opname Adjustment</option>
              <option value="TRANSFER_OUT">Transfer Out</option>
              <option value="TRANSFER_IN">Transfer In</option>
              <option value="OPENING_BALANCE">Opening Balance</option>
            </select>
          ) : null
        }
      />

      <InventorySubNav />

      <div className="flex flex-wrap gap-2 border-b border-line pb-2">
        <button
          type="button"
          onClick={() => setTab("movements")}
          className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
            tab === "movements" ? "bg-ink text-bg" : "text-muted hover:text-ink"
          }`}
        >
          Stock Ledger Movements
        </button>
        <button
          type="button"
          onClick={() => setTab("delivery-orders")}
          className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
            tab === "delivery-orders" ? "bg-ink text-bg" : "text-muted hover:text-ink"
          }`}
        >
          Outbound Delivery Orders &amp; Returns ({deliverableSos.length} Ready)
        </button>
      </div>

      <ErpFeedbackAlerts
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        errorMessage={feedback.errorMessage}
        notice={feedback.notice}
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
          deliverableSos={deliverableSos}
          pendingReturnNotes={pendingReturnNotes}
          canDispatch={canDispatch}
          canReceiveReturn={canReceiveReturn}
          submitting={submitting}
          onDispatch={handleDispatch}
          onReceiveReturn={handleReceiveReturn}
        />
      )}
    </div>
  );
}

export default function InventoryMovementsPage() {
  return (
    <Suspense fallback={<div className="rounded-2xl border border-line bg-surface p-8 text-center text-xs text-muted">Loading...</div>}>
      <InventoryMovementsContent />
    </Suspense>
  );
}
