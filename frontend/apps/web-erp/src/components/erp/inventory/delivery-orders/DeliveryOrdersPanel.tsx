"use client";

import type { CreditNoteDto, DeliveryOrderDto } from "@japra/api-contract";
import { useMemo } from "react";
import type { DeliveryOrderStatusFilter } from "@/components/erp/inventory/movements/useMovementsWorkspace";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import type { ErpSortDir } from "@/components/erp/shared/hooks/useErpSort";
import { ErpTabBar, type ErpButtonTabItem } from "@/components/erp/shared/navigation/ErpTabBar";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
import { DeliveryOrderMobileCards } from "./DeliveryOrderCard";
import { DeliveryOrderTable } from "./DeliveryOrderTable";
import {
  type DeliveryOrderSortKey,
  summarizeDeliveryOrdersCollection,
} from "./deliveryOrderUtils";
import { PendingReturnReceiptsCard } from "./PendingReturnReceiptsCard";

interface DeliveryOrdersPanelProps {
  orders: DeliveryOrderDto[];
  sortKey: DeliveryOrderSortKey | null;
  sortDir: ErpSortDir;
  onToggleSort: (column: DeliveryOrderSortKey) => void;
  totalCount?: number | null;
  statusFilter: DeliveryOrderStatusFilter;
  onStatusFilterChange: (next: DeliveryOrderStatusFilter) => void;
  statusTabs: ReadonlyArray<ErpButtonTabItem<DeliveryOrderStatusFilter>>;
  isFiltered: boolean;
  pendingReturnNotes: CreditNoteDto[];
  canReceiveReturn: boolean;
  canUpdateLogistics: boolean;
  submitting: boolean;
  onReceiveReturn: (creditNoteId: string) => Promise<void>;
  onPrintDocument: (order: DeliveryOrderDto) => void;
  onDownloadPdf: (order: DeliveryOrderDto) => void;
  onEditLogistics: (order: DeliveryOrderDto) => void;
}

/**
 * Sheet orchestrator for Outbound Delivery Orders & Returns: pairs a quiet
 * pending return action queue with a secondary status filter bar and
 * responsive desktop table / mobile cards.
 */
export function DeliveryOrdersPanel({
  orders,
  sortKey,
  sortDir,
  onToggleSort,
  totalCount,
  statusFilter,
  onStatusFilterChange,
  statusTabs,
  isFiltered,
  pendingReturnNotes,
  canReceiveReturn,
  canUpdateLogistics,
  submitting,
  onReceiveReturn,
  onPrintDocument,
  onDownloadPdf,
  onEditLogistics,
}: DeliveryOrdersPanelProps) {
  const collectionSummary = useMemo(
    () => summarizeDeliveryOrdersCollection(orders),
    [orders],
  );

  const countLabel =
    totalCount != null && totalCount > collectionSummary.orderCount
      ? `${collectionSummary.orderCount} shown`
      : `${collectionSummary.orderCount} ${collectionSummary.orderCount === 1 ? "order" : "orders"}`;

  return (
    <div className="space-y-5">
      {canReceiveReturn ? (
        <PendingReturnReceiptsCard
          notes={pendingReturnNotes}
          submitting={submitting}
          onReceiveReturn={onReceiveReturn}
        />
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <ErpTabBar<DeliveryOrderStatusFilter>
          ariaLabel="Filter Delivery Orders by status"
          activeKey={statusFilter}
          onChange={onStatusFilterChange}
          items={statusTabs}
        />

        <p className="text-[11px] tabular-nums text-muted">
          {countLabel} · {collectionSummary.dispatchedUnits} dispatched
          {collectionSummary.backorderUnits > 0 ? (
            <span className="text-danger-ink">
              {" "}
              · {collectionSummary.backorderUnits} backorder
            </span>
          ) : null}
        </p>
      </div>

      {orders.length === 0 ? (
        <ErpStatusBox
          message={
            <div className="space-y-2">
              <p>
                {isFiltered
                  ? "No delivery orders match the current filter."
                  : "No outbound delivery orders recorded yet."}
              </p>
              {statusFilter !== "ALL" ? (
                <ErpButton
                  variant="ghost"
                  size="xs"
                  onClick={() => onStatusFilterChange("ALL")}
                  className="h-auto px-0 py-0 font-medium text-accent hover:bg-transparent hover:underline"
                >
                  Show all delivery orders
                </ErpButton>
              ) : null}
            </div>
          }
        />
      ) : (
        <>
          <DeliveryOrderMobileCards
            orders={orders}
            canUpdateLogistics={canUpdateLogistics}
            onPrintDocument={onPrintDocument}
            onDownloadPdf={onDownloadPdf}
            onEditLogistics={onEditLogistics}
          />
          <DeliveryOrderTable
            orders={orders}
            sortKey={sortKey}
            sortDir={sortDir}
            onToggleSort={onToggleSort}
            canUpdateLogistics={canUpdateLogistics}
            onPrintDocument={onPrintDocument}
            onDownloadPdf={onDownloadPdf}
            onEditLogistics={onEditLogistics}
          />
        </>
      )}
    </div>
  );
}
