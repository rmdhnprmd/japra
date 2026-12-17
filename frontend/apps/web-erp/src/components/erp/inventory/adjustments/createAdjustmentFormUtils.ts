import type {
  ProductDto,
  StockAdjustmentLineInput,
  StockAdjustmentReasonCode,
} from "@japra/api-contract";

export interface AdjustmentDraftLineState {
  key: string;
  product_id: string;
  qty: string;
  batch_id?: string;
  batch_number?: string;
  expiry_date?: string;
  bin_id?: string;
  notes: string;
}

export type AdjustmentDirection = "negative" | "positive";

export interface EvaluatedAdjustmentLine {
  onHandQty: number;
  avgUnitCost: number;
  qty: number;
  signedDelta: number;
  projectedQty: number;
  lineImpactAbs: number;
  signedImpact: number;
  exceedsStock: boolean;
  isValid: boolean;
}

export interface AdjustmentSummary {
  selectedSkuCount: number;
  validCount: number;
  totalAbsQty: number;
  signedTotalQty: number;
  estimatedImpact: number;
  hasInsufficientStock: boolean;
}

export const MAX_ADJUSTMENT_LINES = 100;

export function evaluateAdjustmentLine(
  line: AdjustmentDraftLineState,
  product: ProductDto | undefined,
  branchId: string,
  direction: AdjustmentDirection,
): EvaluatedAdjustmentLine {
  // Match exact branch stock rather than falling back so multi-branch stock never leaks across branches.
  const stock = product?.stocks.find((s) => s.branch_id === branchId);
  const onHandQty = stock?.on_hand_qty ?? 0;
  const avgUnitCost = stock?.avg_unit_cost ?? 0;
  const qtyNum = Number(line.qty);
  const qty = Number.isFinite(qtyNum) && qtyNum > 0 ? qtyNum : 0;
  const isValid = Boolean(product) && qty > 0;
  const signedDelta = direction === "positive" ? qty : -qty;
  const projectedQty = onHandQty + signedDelta;
  const exceedsStock =
    Boolean(product) && direction === "negative" && qty > onHandQty + 0.00001;
  const lineImpactAbs = isValid ? Math.abs(signedDelta * avgUnitCost) : 0;
  const signedImpact = isValid ? signedDelta * avgUnitCost : 0;

  return {
    onHandQty,
    avgUnitCost,
    qty,
    signedDelta,
    projectedQty,
    lineImpactAbs,
    signedImpact,
    exceedsStock,
    isValid,
  };
}

export function computeAdjustmentSummary(
  lines: readonly AdjustmentDraftLineState[],
  productMap: ReadonlyMap<string, ProductDto>,
  branchId: string,
  direction: AdjustmentDirection,
): AdjustmentSummary {
  let selectedSkuCount = 0;
  let validCount = 0;
  let totalAbsQty = 0;
  let signedTotalQty = 0;
  let estimatedImpact = 0;
  let hasInsufficientStock = false;

  for (const line of lines) {
    if (!line.product_id) continue;
    selectedSkuCount += 1;

    const product = productMap.get(line.product_id);
    const evaluated = evaluateAdjustmentLine(line, product, branchId, direction);
    if (!evaluated.isValid) continue;

    validCount += 1;
    totalAbsQty += evaluated.qty;
    signedTotalQty += evaluated.signedDelta;
    estimatedImpact += evaluated.signedImpact;
    if (evaluated.exceedsStock) {
      hasInsufficientStock = true;
    }
  }

  return {
    selectedSkuCount,
    validCount,
    totalAbsQty,
    signedTotalQty,
    estimatedImpact,
    hasInsufficientStock,
  };
}

export function validateAndBuildAdjustmentPayload(input: {
  effectiveBranchId: string;
  adjustmentDate: string;
  reasonCode: StockAdjustmentReasonCode;
  direction: AdjustmentDirection;
  notes: string;
  lines: readonly AdjustmentDraftLineState[];
  productMap: ReadonlyMap<string, ProductDto>;
}):
  | { ok: false; error: string }
  | {
      ok: true;
      payload: {
        branch_id: string;
        adjustment_date: string;
        reason_code: StockAdjustmentReasonCode;
        notes: string | null;
        lines: StockAdjustmentLineInput[];
      };
    } {
  if (!input.effectiveBranchId) {
    return { ok: false, error: "Select a branch before creating an adjustment." };
  }
  if (!input.adjustmentDate.trim()) {
    return { ok: false, error: "Select an adjustment date before saving." };
  }
  if (input.lines.length === 0) {
    return { ok: false, error: "Add at least one SKU line before saving." };
  }

  const payloadLines: StockAdjustmentLineInput[] = [];
  for (const line of input.lines) {
    const product = line.product_id ? input.productMap.get(line.product_id) : undefined;
    const evaluated = evaluateAdjustmentLine(
      line,
      product,
      input.effectiveBranchId,
      input.direction,
    );
    if (!evaluated.isValid) {
      return {
        ok: false,
        error: "Every line needs a product and positive quantity.",
      };
    }
    if (evaluated.exceedsStock) {
      return {
        ok: false,
        error: `Write-off quantity for ${product?.sku ?? "selected SKU"} exceeds on-hand stock in this branch.`,
      };
    }
    payloadLines.push({
      product_id: line.product_id,
      qty_delta: evaluated.signedDelta,
      batch_id: line.batch_id?.trim() || undefined,
      batch_number: line.batch_number?.trim() || undefined,
      expiry_date: line.expiry_date?.trim() || undefined,
      bin_id: line.bin_id?.trim() || undefined,
      notes: line.notes.trim() || null,
    });
  }

  return {
    ok: true,
    payload: {
      branch_id: input.effectiveBranchId,
      adjustment_date: input.adjustmentDate,
      reason_code: input.reasonCode,
      notes: input.notes.trim() || null,
      lines: payloadLines,
    },
  };
}
