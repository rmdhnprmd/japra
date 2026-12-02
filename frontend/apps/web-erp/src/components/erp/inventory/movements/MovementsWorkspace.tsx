"use client";

import { Plus } from "lucide-react";
import { ErpLinkButton, ErpSelect } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { ErpSearchInput } from "@/components/erp/shared/forms/ErpSearchInput";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";
import { DeliveryOrdersPanel } from "../delivery-orders/DeliveryOrdersPanel";
import { InventorySubNav } from "../InventorySubNav";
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
          <div className="flex flex-wrap items-center gap-2">
            {ws.branches.length > 1 ? (
              <ErpSelect
                id="inventory-movement-branch"
                name="branch_id"
                aria-label="Filter stock movements by branch"
                noMargin
                value={ws.branchFilter}
                onChange={(e) => ws.setBranchFilter(e.target.value)}
                className="min-h-9 w-auto bg-surface py-1.5"
              >
                <option value="">Active Branch</option>
                <option value="ALL">All Branches</option>
                {ws.branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} — {b.name}
                  </option>
                ))}
              </ErpSelect>
            ) : null}
            <ErpSelect
              id="inventory-movement-product"
              name="product_id"
              aria-label="Filter stock movements by product"
              noMargin
              value={ws.productId}
              onChange={(e) => ws.setProductId(e.target.value)}
              className="min-h-9 w-auto max-w-60 bg-surface py-1.5"
            >
              <option value="">All products</option>
              {ws.products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.sku} — {p.name}
                </option>
              ))}
            </ErpSelect>
            <MovementTypeFilterSelect value={ws.movementType} onChange={ws.setMovementType} />
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <ErpSearchInput
              id="inventory-do-search"
              name="do_search"
              aria-label="Filter delivery orders by DO, SO, customer, or SKU"
              value={ws.doFilter.search}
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
          filteredOrders={ws.doFilter.filteredItems}
          statusFilter={ws.doFilter.statusFilter}
          onStatusFilterChange={ws.doFilter.setStatusFilter}
          statusTabs={ws.doFilter.statusTabs}
          isFiltered={ws.doFilter.isFiltered}
          pendingReturnNotes={ws.pendingReturnNotes}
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