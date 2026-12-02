import type { PosCatalogProductDto } from "@japra/api-contract";
import { roundRupiah } from "@japra/shared";
import type { CartLine } from "./posCheckoutActions";

export function addProductLine(
  prev: readonly CartLine[],
  product: PosCatalogProductDto,
  uomName?: string,
): CartLine[] {
  const targetUom = uomName ? product.uoms.find((u) => u.uom_name === uomName) : undefined;
  const resolvedUom = targetUom?.uom_name ?? product.base_uom;
  const unitPrice = targetUom?.sell_price ?? product.sell_price;
  const conversion = targetUom?.conversion_to_base ?? 1;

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
}

export function updateProductLineQty(
  prev: readonly CartLine[],
  productId: string,
  uomName: string,
  deltaOrExact: number,
  exact = false,
): CartLine[] {
  return prev
    .map((l) => {
      if (l.product_id !== productId || l.uom_name !== uomName) return l;
      const nextQty = exact ? deltaOrExact : l.qty + deltaOrExact;
      return nextQty > 0 ? { ...l, qty: nextQty } : null;
    })
    .filter((x): x is CartLine => x !== null);
}

export function changeProductLineUom(
  prev: readonly CartLine[],
  productId: string,
  oldUom: string,
  newUom: string,
): CartLine[] {
  const source = prev.find((l) => l.product_id === productId && l.uom_name === oldUom);
  if (!source) return [...prev];
  const match = source.uoms.find((u) => u.uom_name === newUom);
  const resolvedUom = match?.uom_name ?? source.base_uom;
  if (resolvedUom === oldUom) return [...prev];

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
}

export function updateProductLineNote(
  prev: readonly CartLine[],
  productId: string,
  uomName: string,
  note: string,
): CartLine[] {
  const trimmed = note.slice(0, 160);
  return prev.map((l) =>
    l.product_id === productId && l.uom_name === uomName
      ? { ...l, note: trimmed.trim() ? trimmed : null }
      : l,
  );
}
