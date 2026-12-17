import type {
  InventoryValuationMethod,
  ProductCategoryIconKey,
  ProductDto,
} from "@japra/api-contract";
import { resolveBranchStock } from "@/components/erp/shared/line-items/lineItemUtils";
import type { UpsertProductUomInput } from "@/lib/workspace/workspaceClient";

export interface UomConversionRow {
  key: string;
  uom_name: string;
  conversion_to_base: string;
  barcode: string;
  sell_price_override: string;
}

export interface ProductFormValues {
  sku: string;
  name: string;
  categoryId: string;
  shortDescription: string;
  imageDataUrl: string | null;
  barcode: string;
  baseUom: string;
  sellPrice: string;
  branchSellPriceOverride: string;
  taxRate: string;
  reorderLevel: string;
  rackLocation: string;
  isStockTracked: boolean;
  trackBatches: boolean;
  useBins: boolean;
  valuationMethod: "" | InventoryValuationMethod;
  standardCost: string;
  unitWeightKg: string;
}

export const MAX_ALT_UOMS = 10;

export function buildInitialFormValues(
  product?: ProductDto | null,
  branchId?: string,
): ProductFormValues {
  if (!product) {
    return {
      sku: "",
      name: "",
      categoryId: "",
      shortDescription: "",
      imageDataUrl: null,
      barcode: "",
      baseUom: "Pcs",
      sellPrice: "0",
      branchSellPriceOverride: "",
      taxRate: "0.11",
      reorderLevel: "5",
      rackLocation: "",
      isStockTracked: true,
      trackBatches: false,
      useBins: false,
      valuationMethod: "",
      standardCost: "0",
      unitWeightKg: "0",
    };
  }

  const branchStock = resolveBranchStock(product, branchId);

  return {
    sku: product.sku,
    name: product.name,
    categoryId: product.category_id ?? "",
    shortDescription: product.short_description ?? "",
    imageDataUrl: product.image_data_url ?? null,
    barcode: product.barcode ?? "",
    baseUom: product.base_uom,
    sellPrice: String(product.default_sell_price),
    branchSellPriceOverride:
      branchStock?.branch_sell_price_override !== null &&
      branchStock?.branch_sell_price_override !== undefined
        ? String(branchStock.branch_sell_price_override)
        : "",
    taxRate: String(product.tax_rate),
    reorderLevel: String(branchStock?.min_reorder_level ?? 0),
    rackLocation: branchStock?.rack_location ?? "",
    isStockTracked: product.is_stock_tracked,
    trackBatches: Boolean(product.track_batches || product.track_batch_expiry),
    useBins: Boolean(product.use_bins),
    valuationMethod: product.valuation_method ?? "",
    standardCost: String(product.standard_cost ?? 0),
    unitWeightKg: String(product.unit_weight_kg ?? 0),
  };
}

export function createEmptyUomRow(prefix: string, index: number): UomConversionRow {
  return {
    key: `${prefix}-${index}`,
    uom_name: "",
    conversion_to_base: "12",
    barcode: "",
    sell_price_override: "",
  };
}

export function buildInitialUomRows(product?: ProductDto | null): UomConversionRow[] {
  if (!product) return [];
  return product.uoms.map((u, idx) => ({
    key: `uom-existing-${idx}-${u.id}`,
    uom_name: u.uom_name,
    conversion_to_base: String(u.conversion_to_base),
    barcode: u.barcode ?? "",
    sell_price_override: u.sell_price_override !== null ? String(u.sell_price_override) : "",
  }));
}

export function validateAndSerializeUoms(uoms: UomConversionRow[]): {
  ok: true;
  serialized: UpsertProductUomInput[];
} | {
  ok: false;
  error: string;
} {
  const incompleteUom = uoms.find(
    (u) =>
      (u.uom_name.trim() && !(Number(u.conversion_to_base) > 0)) ||
      (!u.uom_name.trim() && (u.barcode.trim() || u.sell_price_override.trim())),
  );
  if (incompleteUom) {
    return {
      ok: false,
      error:
        "Enter a unit name (UoM) and conversion ratio (> 0) for each multi-UoM row, or remove unused rows.",
    };
  }

  return {
    ok: true,
    serialized: uoms
      .filter((u) => u.uom_name.trim() && Number(u.conversion_to_base) > 0)
      .map((u) => ({
        uom_name: u.uom_name.trim(),
        conversion_to_base: Number(u.conversion_to_base),
        barcode: u.barcode.trim() || null,
        sell_price_override:
          u.sell_price_override.trim() !== ""
            ? Math.max(0, Number(u.sell_price_override) || 0)
            : null,
      })),
  };
}

export function hasProductFormChanges(
  current: ProductFormValues,
  initial: ProductFormValues,
  currentUoms: UomConversionRow[],
  initialUoms: UomConversionRow[],
): boolean {
  if (
    current.name.trim() !== initial.name.trim() ||
    current.categoryId !== initial.categoryId ||
    current.shortDescription.trim() !== initial.shortDescription.trim() ||
    current.imageDataUrl !== initial.imageDataUrl ||
    current.barcode.trim() !== initial.barcode.trim() ||
    current.baseUom.trim() !== initial.baseUom.trim() ||
    (Number(current.sellPrice) || 0) !== (Number(initial.sellPrice) || 0) ||
    current.branchSellPriceOverride.trim() !== initial.branchSellPriceOverride.trim() ||
    (Number(current.taxRate) || 0) !== (Number(initial.taxRate) || 0) ||
    (Number(current.reorderLevel) || 0) !== (Number(initial.reorderLevel) || 0) ||
    current.rackLocation.trim() !== initial.rackLocation.trim() ||
    current.isStockTracked !== initial.isStockTracked ||
    current.trackBatches !== initial.trackBatches ||
    current.useBins !== initial.useBins ||
    current.valuationMethod !== initial.valuationMethod ||
    (Number(current.standardCost) || 0) !== (Number(initial.standardCost) || 0) ||
    (Number(current.unitWeightKg) || 0) !== (Number(initial.unitWeightKg) || 0)
  ) {
    return true;
  }

  if (currentUoms.length !== initialUoms.length) {
    return true;
  }

  return currentUoms.some((row, idx) => {
    const base = initialUoms[idx];
    if (!base) return true;
    return (
      row.uom_name.trim() !== base.uom_name.trim() ||
      row.conversion_to_base.trim() !== base.conversion_to_base.trim() ||
      row.barcode.trim() !== base.barcode.trim() ||
      row.sell_price_override.trim() !== base.sell_price_override.trim()
    );
  });
}

export function resolveCategoryIconForPreview(
  categories: ReadonlyArray<{ id: string; icon_key: ProductCategoryIconKey; name: string }>,
  categoryId: string,
): { iconKey: ProductCategoryIconKey | null; categoryName: string | null } {
  const found = categories.find((c) => c.id === categoryId);
  return {
    iconKey: found?.icon_key ?? null,
    categoryName: found?.name ?? null,
  };
}
