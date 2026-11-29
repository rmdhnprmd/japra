"use client";

import { Plus } from "lucide-react";
import { ErpLinkButton } from "@/components/erp/shared/ErpFormPrimitives";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ErpListWorkspaceShell";
import { ErpSearchInput } from "@/components/erp/shared/ErpSearchInput";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ErpSuspenseBoundary";
import { DeliveryOrdersPanel } from "./DeliveryOrdersPanel";
import { InventorySubNav } from "./InventorySubNav";
import { MovementTypeFilterSelect } from "./MovementTypeFilterSelect";
import { MovementsTable } from "./MovementsTable";
import { useMovementsWorkspace } from "./useMovementsWorkspace";

function MovementsWorkspaceContent() {
  const ws = useMovementsWorkspace();

  return (
    <ErpListWorkspaceShell<"movements" | "delivery-orders">
      title="Stock Movements & Outbound Delivery Orders"
      description="Immutable stock ledger, Outbound Delivery Order (DO) dispatch with OOS handling, and Credit Note physical return receipts."
      headerActions={
        ws.tab === "movements" ? (
          <MovementTypeFilterSelect value={ws.movementType} onChange={ws.setMovementType} />
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <ErpSearchInput
              id="inventory-do-search"
              name="do_search"
              aria-label="Filter delivery orders by DO, SO, customer, or SKU"
              value={ws.doSearch}
              onChange={(e) => ws.handleDoSearchChange(e.target.value)}
              placeholder="Filter DO / SO / customer / SKU..."
              containerClassName="w-64 max-w-full sm:w-72"
            />
            {ws.canDispatch ? (
              <ErpLinkButton href="/inventory/movements/delivery-orders/create">
                <Plus className="size-3.5" aria-hidden />
                <span>Dispatch Delivery Order</span>
              </ErpLinkButton>
            ) : null}
          </div>
        )
      }
      subNav={<InventorySubNav />}
      tabs={{
        ariaLabel: "Inventory movements sections",
        activeKey: ws.tab,
        onChange: ws.handleTabChange,
        items: [
          { key: "movements", label: "Stock Ledger Movements" },
          {
            key: "delivery-orders",
            label: "Outbound Delivery Orders & Returns",
            count: ws.deliverableCount,
          },
        ],
      }}
      feedback={ws.feedback}
      redirectBanner={ws.activeNotice ? { kind: "notice", text: ws.activeNotice } : null}
      loading={ws.loading}
      loadingMessage="Loading movements & delivery orders..."
    >
      {ws.tab === "movements" ? (
        <MovementsTable movements={ws.movements} />
      ) : (
        <DeliveryOrdersPanel
          deliveryOrders={ws.deliveryOrders}
          pendingReturnNotes={ws.pendingReturnNotes}
          search={ws.doSearch}
          canReceiveReturn={ws.canReceiveReturn}
          submitting={ws.submitting}
          onReceiveReturn={ws.handleReceiveReturn}
        />
      )}
    </ErpListWorkspaceShell>
  );
}

export function MovementsWorkspace() {
  return (
    <ErpSuspenseBoundary loadingMessage="Loading movements...">
      <MovementsWorkspaceContent />
    </ErpSuspenseBoundary>
  );
}