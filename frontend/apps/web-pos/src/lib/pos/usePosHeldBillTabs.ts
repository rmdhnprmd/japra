"use client";

import type { PosBootstrapDto, PosCatalogProductDto } from "@japra/api-contract";
import { generateUuidV7 } from "@japra/shared";
import { useCallback, useState } from "react";
import { idbDelete, idbPut, type HeldBillRecord } from "./indexedDb";
import type { usePosCartState } from "./usePosCartState";

interface UsePosHeldBillTabsOptions {
  cart: ReturnType<typeof usePosCartState>;
  catalog: PosCatalogProductDto[];
  bootstrap: PosBootstrapDto | null;
  reloadLocalStores: (snap?: PosBootstrapDto | null, snapIsFresh?: boolean) => Promise<void>;
}

export function usePosHeldBillTabs({
  cart,
  catalog,
  bootstrap,
  reloadLocalStores,
}: UsePosHeldBillTabsOptions) {
  const [heldBills, setHeldBills] = useState<HeldBillRecord[]>([]);

  const saveCurrentCartAsHeldBill = useCallback(
    async (explicitLabel?: string): Promise<HeldBillRecord | null> => {
      if (cart.cartLines.length === 0) return null;
      const nowIso = new Date().toISOString();
      const computedLabel =
        explicitLabel?.trim() ||
        cart.orderLabel.trim() ||
        cart.activeBillLabel?.trim() ||
        `Pesanan #${heldBills.length + 1}`;

      const bill: HeldBillRecord = {
        id: generateUuidV7(),
        label: computedLabel,
        created_at: nowIso,
        updated_at: nowIso,
        order_type: cart.orderType,
        order_label: cart.orderLabel.trim() || null,
        customer_id: cart.selectedCustomer?.id ?? null,
        customer_name: cart.selectedCustomer?.name ?? null,
        customer: cart.selectedCustomer ?? null,
        cart_discount_amount: cart.cartDiscountAmount,
        lines: cart.cartLines.map((l) => ({
          product_id: l.product_id,
          sku: l.sku,
          product_name: l.product_name,
          uom_name: l.uom_name,
          conversion_to_base: l.conversion_to_base,
          qty: l.qty,
          unit_price: l.unit_price,
          tax_rate: l.tax_rate,
          discount_amount: l.discount_amount,
          note: l.note ?? null,
        })),
      };
      await idbPut("held_bills", bill);
      return bill;
    },
    [
      cart.activeBillLabel,
      cart.cartDiscountAmount,
      cart.cartLines,
      cart.orderLabel,
      cart.orderType,
      cart.selectedCustomer,
      heldBills.length,
    ],
  );

  const holdCurrentBill = useCallback(
    async (label?: string) => {
      const saved = await saveCurrentCartAsHeldBill(label);
      if (!saved) return;
      cart.clearCart();
      await reloadLocalStores(bootstrap, false);
    },
    [bootstrap, cart, reloadLocalStores, saveCurrentCartAsHeldBill],
  );

  const restoreBillToCart = useCallback(
    async (target: HeldBillRecord) => {
      cart.loadCartSnapshot({
        lines: target.lines.map((l) => {
          const catItem = catalog.find((p) => p.id === l.product_id);
          return {
            ...l,
            note: l.note ?? null,
            image_data_url: catItem?.image_data_url ?? null,
            category_icon_key: catItem?.category_icon_key ?? null,
            uoms: catItem?.uoms ?? [],
            base_uom: catItem?.base_uom ?? l.uom_name,
            base_sell_price: catItem?.sell_price ?? l.unit_price,
          };
        }),
        discountAmount: target.cart_discount_amount,
        orderType: target.order_type ?? "DIRECT",
        orderLabel: target.order_label ?? "",
        activeBillLabel: target.label,
        selectedCustomer:
          target.customer ??
          (target.customer_id && target.customer_name
            ? {
                id: target.customer_id,
                code: "",
                name: target.customer_name,
                phone_number: null,
                loyalty_points: 0,
                lifetime_pos_spend: 0,
              }
            : null),
      });
      await idbDelete("held_bills", target.id);
    },
    [cart, catalog],
  );

  const resumeHeldBill = useCallback(
    async (billId: string) => {
      const target = heldBills.find((b) => b.id === billId);
      if (!target) return;
      await restoreBillToCart(target);
      await reloadLocalStores(bootstrap, false);
    },
    [bootstrap, heldBills, reloadLocalStores, restoreBillToCart],
  );

  const switchToOrderTab = useCallback(
    async (billId: string) => {
      const target = heldBills.find((b) => b.id === billId);
      if (!target) return;
      await saveCurrentCartAsHeldBill();
      await restoreBillToCart(target);
      await reloadLocalStores(bootstrap, false);
    },
    [bootstrap, heldBills, reloadLocalStores, restoreBillToCart, saveCurrentCartAsHeldBill],
  );

  const startNewOrderTab = useCallback(async () => {
    if (cart.cartLines.length === 0) return false;
    await holdCurrentBill();
    return true;
  }, [cart.cartLines.length, holdCurrentBill]);

  const discardHeldBill = useCallback(
    async (billId: string) => {
      await idbDelete("held_bills", billId);
      await reloadLocalStores(bootstrap, false);
    },
    [bootstrap, reloadLocalStores],
  );

  return {
    heldBills,
    setHeldBills,
    holdCurrentBill,
    resumeHeldBill,
    discardHeldBill,
    switchToOrderTab,
    startNewOrderTab,
  };
}
