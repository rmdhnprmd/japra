"use client";

import type { SupplierDetailDto } from "@japra/api-contract";
import { useState } from "react";
import {
  SupplierHistoryBillsTable,
  SupplierHistoryGrnsTable,
  SupplierHistoryOrdersTable,
} from "@/components/erp/purchasing/suppliers/SupplierDetailHistoryTables";
import { ErpSplitFormSection } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { InlineButtonTabBar } from "@/components/erp/shared/navigation/ErpInlineTabBar";

type HistoryTab = "orders" | "bills" | "grns";

/**
 * Tabbed transaction history section showing recent Purchase Orders, Supplier Bills,
 * and Goods Received Notes inside the unboxed Quiet Luxury split detail canvas.
 */
export function SupplierDetailHistoryCard({
  supplier,
}: {
  supplier: SupplierDetailDto;
}) {
  const [activeTab, setActiveTab] = useState<HistoryTab>("orders");

  return (
    <ErpSplitFormSection
      title="Recent Purchasing Transactions"
      description="Latest purchase orders, supplier bills, and goods received notes linked to this supplier."
      actions={
        <InlineButtonTabBar<HistoryTab>
          ariaLabel="Supplier transaction history"
          activeKey={activeTab}
          onChange={setActiveTab}
          size="sm"
          tone="surface"
          items={[
            {
              key: "orders",
              label: "Purchase Orders",
              count: supplier.summary.orders_count,
            },
            {
              key: "bills",
              label: "Supplier Bills",
              count: supplier.summary.bills_count,
            },
            {
              key: "grns",
              label: "Goods Received",
              count: supplier.summary.grns_count,
            },
          ]}
        />
      }
    >
      {activeTab === "orders" ? <SupplierHistoryOrdersTable supplier={supplier} /> : null}
      {activeTab === "bills" ? <SupplierHistoryBillsTable supplier={supplier} /> : null}
      {activeTab === "grns" ? <SupplierHistoryGrnsTable supplier={supplier} /> : null}
    </ErpSplitFormSection>
  );
}
