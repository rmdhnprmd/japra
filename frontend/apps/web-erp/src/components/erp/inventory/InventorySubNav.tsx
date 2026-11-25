"use client";

import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { ErpModuleSubNav } from "@/components/erp/shared/ErpModuleSubNav";

export function InventorySubNav() {
  const { context } = useWorkspaceContext();
  const canTransfer = Boolean(context?.organization.ddns.can_branch_transfer);

  return (
    <ErpModuleSubNav
      tabs={[
        { href: "/inventory/products", label: "Products & Stock" },
        { href: "/inventory/movements", label: "Stock Movements" },
        { href: "/inventory/opnames", label: "Stock Opname" },
        { href: "/inventory/transfers", label: "Branch Transfers", visible: canTransfer || context?.user.is_tenant_admin },
      ]}
    />
  );
}
