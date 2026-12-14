"use client";

import type { CustomerDetailDto } from "@japra/api-contract";
import { useState } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { ErpSplitFormSection } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { InlineButtonTabBar } from "@/components/erp/shared/navigation/ErpInlineTabBar";
import { resolveOperationChildren } from "@/lib/workspace/ddnsNav";
import {
  CustomerRecentInvoicesTable,
  CustomerRecentOrdersTable,
  CustomerRecentQuotationsTable,
} from "./CustomerHistoryTables";

type HistoryTab = "orders" | "invoices" | "quotations";

/**
 * Tabbed transaction history section showing recent Sales Orders, Invoices, and Quotations
 * inside the unboxed Quiet Luxury split detail canvas.
 */
export function CustomerDetailHistoryCard({
  customer,
}: {
  customer: CustomerDetailDto;
}) {
  const [activeTab, setActiveTab] = useState<HistoryTab>("orders");
  const { context, selectedScope } = useWorkspaceContext();
  const canViewInvoices = resolveOperationChildren(
    context,
    selectedScope,
    "sales",
  ).some((sub) => sub.key === "sales-invoices");

  return (
    <ErpSplitFormSection
      title="Recent Sales Transactions"
      description="Latest sales orders, invoices, and quotations linked to this customer."
      actions={
        <InlineButtonTabBar<HistoryTab>
          ariaLabel="Customer transaction history"
          activeKey={activeTab}
          onChange={setActiveTab}
          size="sm"
          tone="surface"
          items={[
            {
              key: "orders",
              label: "Sales Orders",
              count: customer.summary.orders_count,
            },
            {
              key: "invoices",
              label: "Invoices",
              count: customer.summary.invoices_count,
            },
            {
              key: "quotations",
              label: "Quotations",
              count: customer.summary.quotations_count,
            },
          ]}
        />
      }
    >
      {activeTab === "orders" ? (
        <CustomerRecentOrdersTable orders={customer.recent_orders} />
      ) : null}

      {activeTab === "invoices" ? (
        <CustomerRecentInvoicesTable
          invoices={customer.recent_invoices}
          canViewInvoices={canViewInvoices}
        />
      ) : null}

      {activeTab === "quotations" ? (
        <CustomerRecentQuotationsTable quotations={customer.recent_quotations} />
      ) : null}
    </ErpSplitFormSection>
  );
}
