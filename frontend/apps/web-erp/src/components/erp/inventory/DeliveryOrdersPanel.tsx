"use client";

import type { CreditNoteDto, DeliveryOrderDto } from "@japra/api-contract";
import { useMemo, useState } from "react";
import { ErpStatusBox } from "@/components/erp/shared/ErpStatusBox";
import { ErpTabBar, type ErpButtonTabItem } from "@/components/erp/shared/ErpTabBar";
import { DeliveryOrderCard } from "./DeliveryOrderCard";
import { PendingReturnReceiptsCard } from "./PendingReturnReceiptsCard";

type DeliveryOrderStatusFilter = "ALL" | "DISPATCHED" | "PARTIAL" | "HOLD";

const DO_STATUS_FILTERS: Array<{ key: DeliveryOrderStatusFilter; label: string }> = [
  { key: "ALL", label: "All" },
  { key: "DISPATCHED", label: "Dispatched" },
  { key: "PARTIAL", label: "Partial" },
  { key: "HOLD", label: "Hold (OOS)" },
];

function matchesDeliveryOrderStatus(status: string, filter: DeliveryOrderStatusFilter): boolean {
  switch (filter) {
    case "ALL":
      return true;
    case "DISPATCHED":
      return status === "DISPATCHED";
    case "PARTIAL":
      return status === "PARTIAL" || status === "PARTIAL_ON_HOLD";
    case "HOLD":
      return status === "HOLD_OOS_CONFLICT";
  }
}

interface DeliveryOrdersPanelProps {
  deliveryOrders: DeliveryOrderDto[];
  pendingReturnNotes: CreditNoteDto[];
  search: string;
  canReceiveReturn: boolean;
  submitting: boolean;
  onReceiveReturn: (creditNoteId: string) => Promise<void>;
}

export function DeliveryOrdersPanel({
  deliveryOrders,
  pendingReturnNotes,
  search,
  canReceiveReturn,
  submitting,
  onReceiveReturn,
}: DeliveryOrdersPanelProps) {
  const [statusFilter, setStatusFilter] = useState<DeliveryOrderStatusFilter>("ALL");

  const searchedOrders = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return deliveryOrders;
    return deliveryOrders.filter((doItem) => {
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
    });
  }, [deliveryOrders, search]);

  const filterTabs = useMemo<ErpButtonTabItem<DeliveryOrderStatusFilter>[]>(
    () =>
      DO_STATUS_FILTERS.map((tab) => ({
        ...tab,
        count:
          tab.key === "ALL"
            ? searchedOrders.length
            : searchedOrders.filter((item) => matchesDeliveryOrderStatus(item.status, tab.key)).length,
      })),
    [searchedOrders],
  );

  const filteredOrders = useMemo(
    () =>
      statusFilter === "ALL"
        ? searchedOrders
        : searchedOrders.filter((item) => matchesDeliveryOrderStatus(item.status, statusFilter)),
    [searchedOrders, statusFilter],
  );

  const isFiltered = statusFilter !== "ALL" || Boolean(search.trim());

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
        onChange={setStatusFilter}
        items={filterTabs}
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
