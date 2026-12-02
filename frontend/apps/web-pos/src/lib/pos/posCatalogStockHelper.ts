import type { PosCatalogProductDto } from "@japra/api-contract";
import { idbGetAll, saveCatalogSnapshot } from "./indexedDb";

export async function applyCatalogStockDeltas(
  deltas: ReadonlyArray<{ product_id: string; baseQtyDelta: number }>,
): Promise<PosCatalogProductDto[] | null> {
  if (deltas.length === 0) return null;
  const deltaMap = new Map<string, number>();
  for (const d of deltas) deltaMap.set(d.product_id, (deltaMap.get(d.product_id) ?? 0) + d.baseQtyDelta);
  const currentCatalog = await idbGetAll<PosCatalogProductDto>("catalog_items");
  const updatedCatalog = currentCatalog.map((item) => {
    const delta = deltaMap.get(item.id);
    if (!delta || !item.is_stock_tracked) return item;
    return {
      ...item,
      on_hand_qty: Math.round((item.on_hand_qty + delta) * 10000) / 10000,
      available_qty: Math.round((item.available_qty + delta) * 10000) / 10000,
    };
  });
  await saveCatalogSnapshot(updatedCatalog);
  return updatedCatalog;
}
