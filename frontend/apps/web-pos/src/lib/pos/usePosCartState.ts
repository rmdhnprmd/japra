"use client";

import type {
  PosBootstrapDto,
  PosCatalogProductDto,
  PosCrmCustomerDto,
  PosOrderType,
} from "@japra/api-contract";
import { calculatePosCartTotals, roundRupiah } from "@japra/shared";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  addProductLine,
  changeProductLineUom,
  updateProductLineNote,
  updateProductLineQty,
} from "./cartLineReducers";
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
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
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
    });
    return () => {
      cancelled = true;
    };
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
    setCartLines((prev) => addProductLine(prev, product, uomName));
  }, []);

  const updateLineQty = useCallback(
    (productId: string, uomName: string, deltaOrExact: number, exact = false) => {
      setCartLines((prev) => updateProductLineQty(prev, productId, uomName, deltaOrExact, exact));
    },
    [],
  );

  const changeLineUom = useCallback((productId: string, oldUom: string, newUom: string) => {
    setCartLines((prev) => changeProductLineUom(prev, productId, oldUom, newUom));
  }, []);

  const updateLineNote = useCallback((productId: string, uomName: string, note: string) => {
    setCartLines((prev) => updateProductLineNote(prev, productId, uomName, note));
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
