"use client";

import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { ErpModuleSubNav } from "@/components/erp/shared/ErpModuleSubNav";

export function PurchasingSubNav() {
  const { context } = useWorkspaceContext();
  const perms = new Set(context?.user.permissions ?? []);
  const isTa = Boolean(context?.user.is_tenant_admin);

  const canSeeCommercial =
    isTa || perms.has("purchasing.view") || perms.has("purchasing.create_po") || perms.has("purchasing.verify_3way");
  const canSeeGrn =
    isTa || perms.has("purchasing.receive_grn") || perms.has("purchasing.verify_3way") || perms.has("inventory.receive_stock");

  return (
    <ErpModuleSubNav
      tabs={[
        { href: "/purchasing/orders", label: "Purchase Orders", visible: canSeeCommercial },
        { href: "/purchasing/grn", label: "Goods Received (GRN)", visible: canSeeGrn },
        { href: "/purchasing/bills", label: "Supplier Bills", visible: canSeeCommercial },
        { href: "/purchasing/suppliers", label: "Suppliers", visible: canSeeCommercial },
      ]}
    />
  );
}
