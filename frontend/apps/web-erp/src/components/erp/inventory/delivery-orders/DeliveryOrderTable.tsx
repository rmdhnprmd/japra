"use client";

import type { DeliveryOrderDto } from "@japra/api-contract";
import { useState } from "react";
import type { ErpSortDir } from "@/components/erp/shared/hooks/useErpSort";
import { ErpSortableTableHeader } from "@/components/erp/shared/ui/ErpSortableTableHeader";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { DeliveryOrderTableRow } from "./DeliveryOrderTableRow";
import type { DeliveryOrderSortKey } from "./deliveryOrderUtils";

interface DeliveryOrderTableProps {
  orders: DeliveryOrderDto[];
  sortKey: DeliveryOrderSortKey | null;
  sortDir: ErpSortDir;
  onToggleSort: (column: DeliveryOrderSortKey) => void;
  canUpdateLogistics?: boolean;
  onPrintDocument?: (order: DeliveryOrderDto) => void;
  onDownloadPdf?: (order: DeliveryOrderDto) => void;
  onEditLogistics?: (order: DeliveryOrderDto) => void;
}

/**
 * Desktop Outbound Delivery Orders table built on ErpTableShell with inline
 * expandable SKU breakdowns, fulfillment progress, and quick row actions.
 */
export function DeliveryOrderTable({
  orders,
  sortKey,
  sortDir,
  onToggleSort,
  canUpdateLogistics = false,
  onPrintDocument,
  onDownloadPdf,
  onEditLogistics,
}: DeliveryOrderTableProps) {
  const [expandedRows, setExpandedRows] = useState<Record<string, boolean>>({});

  const toggleRow = (orderId: string) => {
    setExpandedRows((prev) => ({
      ...prev,
      [orderId]: !prev[orderId],
    }));
  };

  return (
    <ErpTableShell
      className="hidden lg:block"
      minWidthClassName="min-w-[1060px] border-collapse"
      head={
        <tr className="tracking-wider">
          <ErpSortableTableHeader
            label="Date"
            column="dispatched_at"
            activeKey={sortKey}
            activeDir={sortDir}
            onToggle={onToggleSort}
          />
          <ErpSortableTableHeader
            label="Delivery Order"
            column="do_number"
            activeKey={sortKey}
            activeDir={sortDir}
            onToggle={onToggleSort}
          />
          <ErpSortableTableHeader
            label="Customer"
            column="customer"
            activeKey={sortKey}
            activeDir={sortDir}
            onToggle={onToggleSort}
          />
          <th className="min-w-[200px] whitespace-nowrap px-3 py-3">Items</th>
          <ErpSortableTableHeader
            label="Fulfillment"
            column="fulfillment"
            activeKey={sortKey}
            activeDir={sortDir}
            align="right"
            onToggle={onToggleSort}
          />
          <ErpSortableTableHeader
            label="Dispatched By"
            column="dispatched_by"
            activeKey={sortKey}
            activeDir={sortDir}
            onToggle={onToggleSort}
          />
          <ErpSortableTableHeader
            label="Status"
            column="status"
            activeKey={sortKey}
            activeDir={sortDir}
            onToggle={onToggleSort}
          />
          <th className="w-[84px] whitespace-nowrap px-3 py-3 text-right">Actions</th>
        </tr>
      }
    >
      {orders.map((order) => (
        <DeliveryOrderTableRow
          key={order.id}
          order={order}
          isExpanded={Boolean(expandedRows[order.id])}
          canUpdateLogistics={canUpdateLogistics}
          onToggleExpand={toggleRow}
          onPrintDocument={onPrintDocument}
          onDownloadPdf={onDownloadPdf}
          onEditLogistics={onEditLogistics}
        />
      ))}
    </ErpTableShell>
  );
}
