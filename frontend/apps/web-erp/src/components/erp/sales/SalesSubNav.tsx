"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";

export function SalesSubNav() {
  const pathname = usePathname();
  const { context } = useWorkspaceContext();
  const perms = context?.user.permissions ?? [];
  const isTa = Boolean(context?.user.is_tenant_admin);

  const canOrders =
    isTa || perms.includes("sales.view") || perms.includes("sales.create_order");
  const canInvoices =
    isTa || perms.includes("sales.create_invoice") || perms.includes("sales.verify_ar");

  const tabs = [
    ...(canOrders
      ? [
          { href: "/sales/orders", label: "Sales Orders" },
          { href: "/sales/quotations", label: "Quotations" },
          { href: "/sales/customers", label: "Customers" },
        ]
      : []),
    ...(canInvoices ? [{ href: "/sales/invoices", label: "Invoices & AR" }] : []),
    { href: "/sales/credit-notes", label: "Credit Notes" },
  ];

  return (
    <nav aria-label="Sales sections" className="flex flex-wrap gap-2">
      {tabs.map((tab) => {
        const active = pathname === tab.href;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
              active
                ? "border-accent bg-accent text-white"
                : "border-line bg-surface text-muted hover:bg-surface-2 hover:text-ink"
            }`}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}

