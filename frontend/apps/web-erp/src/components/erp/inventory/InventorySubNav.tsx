"use client";

import { DdnsModuleSubNav } from "@/components/erp/shared/navigation/ErpModuleSubNav";

const INVENTORY_LABELS = {
  "inventory-products": "Products & Stock",
  "inventory-transfers": "Branch Transfers",
} as const;

export function InventorySubNav() {
  return (
    <DdnsModuleSubNav
      operationKey="inventory"
      labelOverrides={INVENTORY_LABELS}
      ariaLabel="Inventory sections"
    />
  );
}
