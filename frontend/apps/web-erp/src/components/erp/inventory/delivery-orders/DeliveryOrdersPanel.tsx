"use client";

import type { CreditNoteDto, DeliveryOrderDto } from "@japra/api-contract";
import type { DeliveryOrderStatusFilter } from "@/components/erp/inventory/movements/useMovementsWorkspace";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
import { ErpTabBar, type ErpButtonTabItem } from "@/components/erp/shared/navigation/ErpTabBar";
import { DeliveryOrderCard } from "./DeliveryOrderCard";
import { PendingReturnReceiptsCard } from "./PendingReturnReceiptsCard";

interface DeliveryOrdersPanelProps {
  filteredOrders: DeliveryOrderDto[];
  statusFilter: DeliveryOrderStatusFilter;
  onStatusFilterChange: (next: DeliveryOrderStatusFilter) => void;
  statusTabs: ReadonlyArray<ErpButtonTabItem<DeliveryOrderStatusFilter>>;
  isFiltered: boolean;
  pendingReturnNotes: CreditNoteDto[];
  canReceiveReturn: boolean;
  submitting: boolean;
  onReceiveReturn: (creditNoteId: string) => Promise<void>;
}

export function DeliveryOrdersPanel({
  filteredOrders,
  statusFilter,
  onStatusFilterChange,
  statusTabs,
  isFiltered,
  pendingReturnNotes,
  canReceiveReturn,
  submitting,
  onReceiveReturn,
}: DeliveryOrdersPanelProps) {
  return (
    <div className="space-y-5">
      {canReceiveReturn ? (
        <PendingReturnReceiptsCard
          notes={pendingReturnNotes}
          submitting={submitting}
          onReceiveReturn={onReceiveReturn}
        />
      ) : null}

      <ErpTabBar<DeliveryOrderStatusFilter>
        ariaLabel="Filter Delivery Orders by status"
        activeKey={statusFilter}
        onChange={onStatusFilterChange}
        items={statusTabs}
      />

      {filteredOrders.length === 0 ? (
        <ErpStatusBox
          message={
            isFiltered
              ? "No Outbound Delivery Orders match the current filter."
              : "No Outbound Delivery Orders recorded yet."
          }
        />
      ) : (
        <div className="space-y-3">
          {filteredOrders.map((doItem) => (
            <DeliveryOrderCard key={doItem.id} order={doItem} />
          ))}
        </div>
      )}
    </div>
  );
}
