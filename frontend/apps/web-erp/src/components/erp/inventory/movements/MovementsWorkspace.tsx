"use client";

import { Download, Printer } from "lucide-react";
import {
  ErpButton,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpBanner } from "@/components/erp/shared/ui/ErpBanner";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { ErpRefreshButton } from "@/components/erp/shared/ui/ErpRefreshButton";
import { ErpSearchInput } from "@/components/erp/shared/forms/ErpSearchInput";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";
import { DeliveryOrderLogisticsModal } from "../delivery-orders/DeliveryOrderLogisticsModal";
import { DeliveryOrderPrintModal } from "../delivery-orders/DeliveryOrderPrintModal";
import { DeliveryOrdersPanel } from "../delivery-orders/DeliveryOrdersPanel";
import { InventorySubNav } from "../InventorySubNav";
import { MovementTypeFilterSelect } from "./MovementTypeFilterSelect";
import { MovementsTable } from "./MovementsTable";
import { useMovementsWorkspace } from "./useMovementsWorkspace";

function MovementsWorkspaceContent() {
  const ws = useMovementsWorkspace();

  return (
    <>
      <ErpListWorkspaceShell<"movements" | "delivery-orders">
      title="Stock Movements & Outbound Delivery Orders"
      description="Immutable stock ledger, Outbound Delivery Order (DO) dispatch with OOS handling, and Credit Note physical return receipts."
      createAction={{
        href: "/inventory/movements/delivery-orders/create",
        label: "Dispatch Delivery Order",
        visible: ws.tab === "delivery-orders" && ws.canDispatch,
      }}
      sheetActions={
        ws.tab === "movements" ? (
          <div className="flex w-full min-w-0 flex-wrap items-center justify-end gap-2 sm:w-auto">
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
            <ErpRefreshButton
              refreshing={ws.loading}
              disabled={ws.loading || ws.submitting}
              onClick={() => void ws.reload()}
              ariaLabel="Refresh stock movements"
              rounded="xl"
              className="size-9 shrink-0 px-0"
            />
            <ErpButton
              type="button"
              variant="secondary"
              size="sm"
              rounded="xl"
              className="min-h-9 shrink-0 gap-1.5 whitespace-nowrap px-3.5"
              disabled={ws.loading || ws.exportingCsv}
              onClick={() => void ws.handleExportCsv()}
            >
              <Download className="size-3.5 shrink-0" aria-hidden />
              <span>{ws.exportingCsv ? "Exporting..." : "Export CSV"}</span>
            </ErpButton>
          </div>
        ) : (
          <div className="flex w-full min-w-0 flex-wrap items-center justify-end gap-2 sm:w-auto">
            <ErpSearchInput
              id="inventory-do-search"
              name="do_search"
              aria-label="Filter delivery orders by DO, SO, customer, or SKU"
              value={ws.doFilter.search}
              onChange={(e) => ws.handleDoSearchChange(e.target.value)}
              placeholder="Filter DO / SO / customer / SKU..."
              containerClassName="w-64 max-w-full sm:w-72"
            />
            <ErpRefreshButton
              refreshing={ws.loading}
              disabled={ws.loading || ws.submitting}
              onClick={() => void ws.reload()}
              ariaLabel="Refresh delivery orders"
              rounded="xl"
              className="size-9 shrink-0 px-0"
            />
            <ErpButton
              type="button"
              variant="secondary"
              size="sm"
              rounded="xl"
              className="min-h-9 shrink-0 gap-1.5 whitespace-nowrap px-3.5"
              disabled={ws.loading || ws.exportingCsv}
              onClick={() => void ws.handleExportCsv()}
            >
              <Download className="size-3.5 shrink-0" aria-hidden />
              <span>{ws.exportingCsv ? "Exporting..." : "Export CSV"}</span>
            </ErpButton>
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
        className: "lg:flex-wrap 2xl:flex-nowrap",
      }}
      feedback={ws.feedback}
      redirectBanner={ws.activeNotice ? { kind: "notice", text: ws.activeNotice } : null}
      beforeContent={
        ws.showDispatchedShortcut && ws.dispatchedDoNumber ? (
          <ErpBanner
            tone="success"
            role="status"
            onDismiss={ws.dismissDispatchedBanner}
            actions={
              <ErpButton
                type="button"
                variant="secondary"
                size="sm"
                disabled={!ws.recentlyDispatchedOrder}
                onClick={() => {
                  if (ws.recentlyDispatchedOrder) {
                    ws.printTarget.openWith(ws.recentlyDispatchedOrder);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-lg"
              >
                <Printer className="size-3.5" aria-hidden />
                <span>Print Delivery Order</span>
              </ErpButton>
            }
          >
            Delivery Order{" "}
            <span className="font-mono font-semibold text-ink">
              {ws.dispatchedDoNumber}
            </span>{" "}
            dispatched. Ready to print Delivery Order (A4 or Dot Matrix).
          </ErpBanner>
        ) : undefined
      }
      loading={ws.loading}
      loadingMessage="Loading movements & delivery orders..."
      pagination={
        ws.tab === "movements"
          ? {
              pagination: ws.movementsPagination,
              onPageChange: ws.setMovementsPage,
              onPerPageChange: ws.setMovementsPerPage,
              itemLabel: "movements",
              disabled: ws.loading,
            }
          : {
              pagination: ws.doFilter.paginationMeta,
              onPageChange: ws.doFilter.setPage,
              onPerPageChange: ws.doFilter.setPerPage,
              itemLabel: "delivery orders",
              disabled: ws.loading,
            }
      }
    >
      {ws.tab === "movements" ? (
        <MovementsTable
          movements={ws.movements}
          isFiltered={ws.isMovementsFiltered}
          sortKey={ws.sortKey}
          sortDir={ws.sortDir}
          onToggleSort={ws.toggleSort}
        />
      ) : (
        <DeliveryOrdersPanel
          orders={ws.deliveryOrders}
          sortKey={ws.doFilter.sortKey}
          sortDir={ws.doFilter.sortDir}
          onToggleSort={ws.doFilter.toggleSort}
          totalCount={ws.doFilter.paginationMeta?.total}
          statusFilter={ws.doFilter.statusFilter}
          onStatusFilterChange={ws.doFilter.setStatusFilter}
          statusTabs={ws.doFilter.statusTabs}
          isFiltered={ws.doFilter.isFiltered}
          pendingReturnNotes={ws.pendingReturnNotes}
          canReceiveReturn={ws.canReceiveReturn}
          canUpdateLogistics={ws.canDispatch}
          submitting={ws.submitting}
          onReceiveReturn={ws.handleReceiveReturn}
          onPrintDocument={ws.printTarget.openWith}
          onDownloadPdf={(order) => void ws.handleDownloadDoPdf(order)}
          onEditLogistics={ws.logisticsTarget.openWith}
        />
      )}
    </ErpListWorkspaceShell>
      <DeliveryOrderLogisticsModal
        order={ws.logisticsTarget.target}
        open={ws.logisticsTarget.open}
        submitting={ws.submitting}
        onClose={ws.logisticsTarget.close}
        onExited={ws.logisticsTarget.clear}
        onSubmit={ws.handleUpdateLogistics}
      />
      <DeliveryOrderPrintModal
        order={ws.printTarget.target}
        open={ws.printTarget.open}
        onClose={ws.printTarget.close}
        onExited={ws.printTarget.clear}
      />
    </>
  );
}

export function MovementsWorkspace() {
  return (
    <ErpSuspenseBoundary loadingMessage="Loading movements...">
      <MovementsWorkspaceContent />
    </ErpSuspenseBoundary>
  );
}