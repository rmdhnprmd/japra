"use client";

import type {
  PosBootstrapDto,
  PosCatalogProductDto,
  PosCrmCustomerDto,
  PosOrderType,
} from "@japra/api-contract";
import { calculatePosCartTotals, roundRupiah } from "@japra/shared";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { loadDraftCartFromStorage, saveDraftCartToStorage } from "./draftCartStorage";
import type { CartLine } from "./posCheckoutActions";

export function usePosCartState(bootstrap: PosBootstrapDto | null) {
  const [cartLines, setCartLines] = useState<CartLine[]>([]);
  const [cartDiscountAmount, setCartDiscountRaw] = useState(0);
  const [selectedCustomer, setSelectedCustomer] = useState<PosCrmCustomerDto | null>(null);
  const [orderType, setOrderType] = useState<PosOrderType>("DIRECT");
  const [orderLabel, setOrderLabelRaw] = useState("");
  const [activeBillLabel, setActiveBillLabel] = useState<string | null>(null);
  const draftHydratedRef = useRef(false);

  useEffect(() => {
    const draft = loadDraftCartFromStorage();
    if (draft) {
      setCartLines(draft.lines);
      setCartDiscountRaw(draft.discountAmount);
      setSelectedCustomer(draft.selectedCustomer);
      setOrderType(draft.orderType ?? "DIRECT");
      setOrderLabelRaw(draft.orderLabel ?? "");
      setActiveBillLabel(draft.activeBillLabel ?? null);
    }
    draftHydratedRef.current = true;
  }, []);

  useEffect(() => {
    if (!draftHydratedRef.current) return;
    saveDraftCartToStorage({
      lines: cartLines,
      discountAmount: cartDiscountAmount,
      selectedCustomer,
      orderType,
      orderLabel,
      activeBillLabel,
    });
  }, [activeBillLabel, cartDiscountAmount, cartLines, orderLabel, orderType, selectedCustomer]);

  const addProductToCart = useCallback((product: PosCatalogProductDto, uomName?: string) => {
    const targetUom = uomName ? product.uoms.find((u) => u.uom_name === uomName) : undefined;
    const resolvedUom = targetUom?.uom_name ?? product.base_uom;
    const unitPrice = targetUom?.sell_price ?? product.sell_price;
    const conversion = targetUom?.conversion_to_base ?? 1;

    setCartLines((prev) => {
      const idx = prev.findIndex((l) => l.product_id === product.id && l.uom_name === resolvedUom);
      if (idx >= 0) {
        return prev.map((l, i) => (i === idx ? { ...l, qty: l.qty + 1 } : l));
      }
      return [
        ...prev,
        {
          product_id: product.id,
          sku: product.sku,
          product_name: product.name,
          uom_name: resolvedUom,
          conversion_to_base: conversion,
          qty: 1,
          unit_price: unitPrice,
          tax_rate: product.tax_rate,
          discount_amount: 0,
          note: null,
          image_data_url: product.image_data_url ?? null,
          category_icon_key: product.category_icon_key ?? null,
          uoms: product.uoms,
          base_uom: product.base_uom,
          base_sell_price: product.sell_price,
        },
      ];
    });
  }, []);

  const updateLineQty = useCallback(
    (productId: string, uomName: string, deltaOrExact: number, exact = false) => {
      setCartLines((prev) =>
        prev
          .map((l) => {
            if (l.product_id !== productId || l.uom_name !== uomName) return l;
            const nextQty = exact ? deltaOrExact : l.qty + deltaOrExact;
            return nextQty > 0 ? { ...l, qty: nextQty } : null;
          })
          .filter((x): x is CartLine => x !== null),
      );
    },
    [],
  );

  const changeLineUom = useCallback((productId: string, oldUom: string, newUom: string) => {
    setCartLines((prev) => {
      const source = prev.find((l) => l.product_id === productId && l.uom_name === oldUom);
      if (!source) return prev;
      const match = source.uoms.find((u) => u.uom_name === newUom);
      const resolvedUom = match?.uom_name ?? source.base_uom;
      if (resolvedUom === oldUom) return prev;

      const existingTarget = prev.find((l) => l.product_id === productId && l.uom_name === resolvedUom);
      if (existingTarget) {
        return prev
          .filter((l) => !(l.product_id === productId && l.uom_name === oldUom))
          .map((l) =>
            l.product_id === productId && l.uom_name === resolvedUom
              ? {
                  ...l,
                  qty: l.qty + source.qty,
                  discount_amount: roundRupiah(l.discount_amount + source.discount_amount),
                  note: l.note ?? source.note ?? null,
                }
              : l,
          );
      }

      return prev.map((l) => {
        if (l.product_id !== productId || l.uom_name !== oldUom) return l;
        return {
          ...l,
          uom_name: resolvedUom,
          conversion_to_base: match?.conversion_to_base ?? 1,
          unit_price: match?.sell_price ?? l.base_sell_price,
        };
      });
    });
  }, []);

  const updateLineNote = useCallback((productId: string, uomName: string, note: string) => {
    const trimmed = note.slice(0, 160);
    setCartLines((prev) =>
      prev.map((l) =>
        l.product_id === productId && l.uom_name === uomName
          ? { ...l, note: trimmed.trim() ? trimmed : null }
          : l,
      ),
    );
  }, []);

  const setCartDiscountAmount = useCallback(
    (amt: number) => setCartDiscountRaw(Math.max(0, roundRupiah(amt))),
    [],
  );
  const setOrderLabel = useCallback((label: string) => setOrderLabelRaw(label.slice(0, 60)), []);

  const clearCart = useCallback(() => {
    setCartLines([]);
    setCartDiscountRaw(0);
    setSelectedCustomer(null);
    setOrderType("DIRECT");
    setOrderLabelRaw("");
    setActiveBillLabel(null);
  }, []);

  const loadCartSnapshot = useCallback(
    (snapshot: {
      lines: CartLine[];
      discountAmount: number;
      selectedCustomer: PosCrmCustomerDto | null;
      orderType: PosOrderType;
      orderLabel: string;
      activeBillLabel: string | null;
    }) => {
      setCartLines(snapshot.lines);
      setCartDiscountRaw(snapshot.discountAmount);
      setSelectedCustomer(snapshot.selectedCustomer);
      setOrderType(snapshot.orderType);
      setOrderLabelRaw(snapshot.orderLabel.slice(0, 60));
      setActiveBillLabel(snapshot.activeBillLabel);
    },
    [],
  );

  const cartTotals = useMemo(
    () =>
      calculatePosCartTotals(
        cartLines.map((l) => ({
          qty: l.qty,
          unitPrice: l.unit_price,
          taxRate: l.tax_rate,
          discountAmount: l.discount_amount,
        })),
        {
          cartDiscountAmount,
          serviceChargeRate: bootstrap?.branch.service_charge_rate ?? 0,
          isTaxInclusive: bootstrap?.branch.is_tax_inclusive ?? false,
          branchTaxRate: bootstrap?.branch.tax_rate ?? 0,
        },
      ),
    [bootstrap?.branch, cartDiscountAmount, cartLines],
  );

  return {
    cartLines,
    cartDiscountAmount,
    selectedCustomer,
    orderType,
    orderLabel,
    activeBillLabel,
    cartTotals,
    addProductToCart,
    updateLineQty,
    changeLineUom,
    updateLineNote,
    setCartDiscountAmount,
    setSelectedCustomer,
    setOrderType,
    setOrderLabel,
    clearCart,
    loadCartSnapshot,
  };
}
