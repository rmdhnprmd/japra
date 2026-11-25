"use client";

import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { ErpModuleSubNav } from "@/components/erp/shared/ErpModuleSubNav";
import { hasWorkspacePermission } from "@/components/erp/shared/erpPermissions";

export function SalesSubNav() {
  const { context } = useWorkspaceContext();

  const canOrders = hasWorkspacePermission(context, "sales.view", "sales.create_order");
  const canInvoices = hasWorkspacePermission(context, "sales.create_invoice", "sales.verify_ar");

  return (
    <ErpModuleSubNav
      variant="pills"
      ariaLabel="Sales sections"
      tabs={[
        { href: "/sales/orders", label: "Sales Orders", visible: canOrders },
        { href: "/sales/quotations", label: "Quotations", visible: canOrders },
        { href: "/sales/customers", label: "Customers", visible: canOrders },
        { href: "/sales/invoices", label: "Invoices & AR", visible: canInvoices },
        { href: "/sales/credit-notes", label: "Credit Notes" },
      ]}
    />
  );
}
