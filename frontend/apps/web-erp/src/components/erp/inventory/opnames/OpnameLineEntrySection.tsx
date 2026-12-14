"use client";

import type { ProductDto } from "@japra/api-contract";
import { Check } from "lucide-react";
import { type FormEvent, type RefObject, useMemo } from "react";
import {
  ERP_SPLIT_INPUT_CLASS,
  ErpSplitFormSection,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import {
  ErpButton,
  ErpFormField,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { resolveBranchStock } from "@/components/erp/shared/line-items/lineItemUtils";
import { ErpSheetSummaryStrip } from "@/components/erp/shared/overlays/ErpSheetModal";
import { formatIdr } from "@/lib/workspace/formatters";
import { formatOpnameQty, formatSignedOpnameQty } from "./opnameUtils";

interface OpnameLineEntrySectionProps {
  opnameId: string;
  opnameNumber: string;
  branchId: string;
  products: ProductDto[];
  countedProductIds: ReadonlySet<string>;
  selectedProductId: string;
  countedQty: string;
  lineNotes: string;
  submitting: boolean;
  qtyInputRef: RefObject<HTMLInputElement | null>;
  onSelectProduct: (productId: string) => void;
  onCountedQtyChange: (qty: string) => void;
  onLineNotesChange: (notes: string) => void;
  onSubmitCount: (e: FormEvent<HTMLFormElement>) => void;
}

export function OpnameLineEntrySection({
  opnameId,
  opnameNumber,
  branchId,
  products,
  countedProductIds,
  selectedProductId,
  countedQty,
  lineNotes,
  submitting,
  qtyInputRef,
  onSelectProduct,
  onCountedQtyChange,
  onLineNotesChange,
  onSubmitCount,
}: OpnameLineEntrySectionProps) {
  const selectableProducts = useMemo(() => {
    const tracked = products.filter((p) => p.is_stock_tracked);
    return tracked.length > 0 ? tracked : products;
  }, [products]);

  const selectedProduct = useMemo(
    () => selectableProducts.find((p) => p.id === selectedProductId),
    [selectableProducts, selectedProductId],
  );

  const isRecounting = Boolean(selectedProductId && countedProductIds.has(selectedProductId));
  const branchStock = resolveBranchStock(selectedProduct, branchId);
  const systemOnHand = branchStock?.on_hand_qty ?? 0;
  const avgUnitCost = branchStock?.avg_unit_cost ?? 0;
  const parsedCounted = Math.max(0, Number(countedQty) || 0);
  const projectedVarianceQty = parsedCounted - systemOnHand;
  const projectedVarianceValue = projectedVarianceQty * avgUnitCost;
  const baseUom = selectedProduct?.base_uom ?? "Unit";

  const previewTone =
    Math.abs(projectedVarianceQty) < 0.0001
      ? "muted"
      : projectedVarianceQty > 0
        ? "positive"
        : "danger";

  return (
    <ErpSplitFormSection
      title="Record Physical Count"
      description={
        isRecounting
          ? "Updating an existing SKU refreshes its timestamped snapshot and variance."
          : "Select a SKU and enter the physical shelf quantity observed right now."
      }
    >
      <form onSubmit={onSubmitCount} className="space-y-4">
        <div className="grid gap-3.5 sm:grid-cols-12">
          <ErpFormField
            htmlFor={`opname-sku-${opnameId}`}
            label="SKU / Product"
            required
            className="sm:col-span-8"
          >
            <ErpSelect
              id={`opname-sku-${opnameId}`}
              name="product_id"
              rounded="xl"
              noMargin
              disabled={submitting}
              aria-label={`Select SKU to count for ${opnameNumber}`}
              value={selectedProductId}
              onChange={(e) => onSelectProduct(e.target.value)}
              className={ERP_SPLIT_INPUT_CLASS}
            >
              <option value="">Select SKU to count...</option>
              {selectableProducts.map((product) => {
                const alreadyCounted = countedProductIds.has(product.id);
                return (
                  <option key={product.id} value={product.id}>
                    {product.sku} — {product.name} ({product.base_uom})
                    {alreadyCounted ? " · Counted" : ""}
                  </option>
                );
              })}
            </ErpSelect>
          </ErpFormField>

          <ErpFormField
            htmlFor={`opname-qty-${opnameId}`}
            label={`Counted Qty${selectedProduct ? ` (${baseUom})` : ""}`}
            required
            className="sm:col-span-4"
          >
            <ErpInput
              ref={qtyInputRef}
              id={`opname-qty-${opnameId}`}
              name="counted_qty"
              type="number"
              min="0"
              step="0.01"
              rounded="xl"
              mono
              noMargin
              required
              autoComplete="off"
              disabled={submitting}
              aria-label={`Counted quantity for ${opnameNumber}`}
              value={countedQty}
              onChange={(e) => onCountedQtyChange(e.target.value)}
              placeholder="0"
              className={ERP_SPLIT_INPUT_CLASS}
            />
          </ErpFormField>

          <ErpFormField
            htmlFor={`opname-line-notes-${opnameId}`}
            label="Line Note"
            className="sm:col-span-8"
          >
            <ErpInput
              id={`opname-line-notes-${opnameId}`}
              name="line_notes"
              type="text"
              maxLength={300}
              rounded="xl"
              noMargin
              autoComplete="off"
              disabled={submitting}
              value={lineNotes}
              onChange={(e) => onLineNotesChange(e.target.value)}
              placeholder="Optional (e.g. Damaged seal on top rack)"
              className={ERP_SPLIT_INPUT_CLASS}
            />
          </ErpFormField>

          <div className="flex items-end sm:col-span-4">
            <ErpButton
              type="submit"
              variant="secondary"
              rounded="xl"
              fullWidth
              disabled={submitting || !selectedProductId}
              className="h-10 bg-surface font-semibold"
            >
              <Check className="size-3.5" aria-hidden />
              <span>{isRecounting ? "Update Count" : "Record Count"}</span>
            </ErpButton>
          </div>
        </div>

        {selectedProduct ? (
          <div className="rounded-xl border border-line bg-bg/45 px-4 py-3">
            <ErpSheetSummaryStrip
              items={[
                {
                  label: "System On-Hand",
                  value: `${formatOpnameQty(systemOnHand)} ${baseUom}`,
                  mono: true,
                },
                {
                  label: "Unit Avg Cost",
                  value: formatIdr(avgUnitCost),
                  mono: true,
                },
                {
                  label: "Projected Variance",
                  value: `${formatSignedOpnameQty(projectedVarianceQty)} (${
                    projectedVarianceValue > 0
                      ? `+${formatIdr(projectedVarianceValue)}`
                      : formatIdr(projectedVarianceValue)
                  })`,
                  mono: true,
                  tone: previewTone,
                },
              ]}
            />
          </div>
        ) : null}
      </form>
    </ErpSplitFormSection>
  );
}
