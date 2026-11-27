"use client";

import type { ProductDto, PurchaseOrderDto } from "@japra/api-contract";
import { Plus, Trash2 } from "lucide-react";
import { formatIdr } from "@/lib/workspace/formatters";

export interface DraftPoLineState {
  key: string;
  product_id: string;
  uom_name: string;
  ordered_qty: string;
  unit_price: string;
  tax_rate: string;
  notes: string;
}

export interface DraftPoTotals {
  subtotal: number;
  tax: number;
  total: number;
  totalQty: number;
}

const STANDARD_TAX_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: "0", label: "0% (Non-PPN)" },
  { value: "0.11", label: "11% (PPN)" },
  { value: "0.12", label: "12% (PPN)" },
];

export function createEmptyDraftPoLine(
  key: string,
  products: ProductDto[] = [],
  prefillFirstProduct = false,
  branchId?: string | null,
): DraftPoLineState {
  const firstProduct = prefillFirstProduct ? products[0] : undefined;
  const branchStock = firstProduct
    ? firstProduct.stocks.find((s) => !branchId || s.branch_id === branchId) ??
      firstProduct.stocks[0]
    : undefined;
  const suggestedCost =
    branchStock && branchStock.avg_unit_cost > 0 ? String(Math.round(branchStock.avg_unit_cost)) : "0";

  return {
    key,
    product_id: firstProduct?.id ?? "",
    uom_name: firstProduct?.base_uom ?? "",
    ordered_qty: "1",
    unit_price: suggestedCost,
    tax_rate: String(firstProduct?.tax_rate ?? 0.11),
    notes: "",
  };
}

export function buildDraftPoLinesFromOrder(
  order: PurchaseOrderDto,
  products: ProductDto[],
): DraftPoLineState[] {
  if (order.lines.length > 0) {
    return order.lines.map((line, index) => ({
      key: line.id || `line-${index}`,
      product_id: line.product_id,
      uom_name: line.uom_name,
      ordered_qty: String(line.ordered_qty),
      unit_price: String(line.unit_price),
      tax_rate: String(line.tax_rate),
      notes: "",
    }));
  }

  return [createEmptyDraftPoLine("line-0", products, true, order.branch_id)];
}

export function calculateDraftPoTotals(lines: DraftPoLineState[]): DraftPoTotals {
  return lines.reduce<DraftPoTotals>(
    (acc, line) => {
      if (!line.product_id) return acc;
      const qty = Math.max(0, Number(line.ordered_qty) || 0);
      const price = Math.max(0, Number(line.unit_price) || 0);
      const rate = Math.min(1, Math.max(0, Number(line.tax_rate) || 0));
      const sub = qty * price;
      const tax = sub * rate;
      return {
        subtotal: acc.subtotal + sub,
        tax: acc.tax + tax,
        total: acc.total + sub + tax,
        totalQty: acc.totalQty + qty,
      };
    },
    { subtotal: 0, tax: 0, total: 0, totalQty: 0 },
  );
}

export function serializeDraftPoLines(lines: DraftPoLineState[]) {
  return lines.map((line) => ({
    product_id: line.product_id,
    uom_name: line.uom_name.trim() || undefined,
    ordered_qty: Number(line.ordered_qty) || 1,
    unit_price: Math.max(0, Number(line.unit_price) || 0),
    tax_rate: Math.min(1, Math.max(0, Number(line.tax_rate) || 0)),
    notes: line.notes.trim() || undefined,
  }));
}

interface PurchaseOrderLineItemsEditorProps {
  lines: DraftPoLineState[];
  products: ProductDto[];
  branchId?: string | null;
  submitting?: boolean;
  idPrefix: string;
  showLineNotes?: boolean;
  onAddLine: () => void;
  onChangeLines: (updater: (prev: DraftPoLineState[]) => DraftPoLineState[]) => void;
}

export function PurchaseOrderLineItemsEditor({
  lines,
  products,
  branchId,
  submitting = false,
  idPrefix,
  showLineNotes = true,
  onAddLine,
  onChangeLines,
}: PurchaseOrderLineItemsEditorProps) {
  function updateLine(key: string, patch: Partial<DraftPoLineState>) {
    onChangeLines((prev) => prev.map((line) => (line.key === key ? { ...line, ...patch } : line)));
  }

  function handleProductChange(key: string, nextProductId: string) {
    const product = products.find((p) => p.id === nextProductId);
    const branchStock = product
      ? product.stocks.find((s) => !branchId || s.branch_id === branchId) ?? product.stocks[0]
      : undefined;

    onChangeLines((prev) =>
      prev.map((line) => {
        if (line.key !== key) return line;
        const currentPrice = Number(line.unit_price) || 0;
        const shouldPrefillPrice =
          currentPrice === 0 && branchStock && branchStock.avg_unit_cost > 0;
        return {
          ...line,
          product_id: nextProductId,
          uom_name: product?.base_uom ?? "",
          tax_rate: String(product?.tax_rate ?? 0.11),
          unit_price: shouldPrefillPrice
            ? String(Math.round(branchStock.avg_unit_cost))
            : line.unit_price,
        };
      }),
    );
  }

  function removeLine(key: string) {
    onChangeLines((prev) => (prev.length > 1 ? prev.filter((line) => line.key !== key) : prev));
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs font-semibold text-ink">Order Items ({lines.length})</p>
          <p className="text-[11px] text-muted">
            Add 1–100 SKUs to this purchase order with UoM, unit price, and PPN rate.
          </p>
        </div>
        <button
          type="button"
          onClick={onAddLine}
          disabled={products.length === 0 || submitting || lines.length >= 100}
          className="inline-flex items-center gap-1.5 rounded-lg border border-line-strong bg-bg px-3 py-1.5 text-xs font-medium text-ink transition hover:border-accent hover:bg-surface-2 disabled:opacity-50"
        >
          <Plus className="size-3.5" aria-hidden />
          <span>Add Item</span>
        </button>
      </div>

      <div className="space-y-2.5">
        {lines.map((line, index) => {
          const product = products.find((p) => p.id === line.product_id);
          const branchStock = product
            ? product.stocks.find((s) => !branchId || s.branch_id === branchId) ?? product.stocks[0]
            : undefined;

          const uomOptions = product
            ? [product.base_uom, ...product.uoms.map((u) => u.uom_name)].filter(
                (value, idx, arr) => arr.indexOf(value) === idx,
              )
            : line.uom_name
              ? [line.uom_name]
              : [];

          const qty = Math.max(0, Number(line.ordered_qty) || 0);
          const price = Math.max(0, Number(line.unit_price) || 0);
          const rate = Math.min(1, Math.max(0, Number(line.tax_rate) || 0));
          const lineTotal = qty * price * (1 + rate);

          const taxValueStr = String(rate);
          const hasCustomTaxOption = !STANDARD_TAX_OPTIONS.some(
            (opt) => Number(opt.value) === rate,
          );

          return (
            <div
              key={line.key}
              className="rounded-xl border border-line bg-bg/60 p-3.5 transition focus-within:border-accent/60"
            >
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] font-semibold text-accent">
                  Item #{index + 1}
                </span>
                <div className="flex items-center gap-3">
                  <span className="font-mono text-[11px] font-medium text-ink">
                    Line Total: {formatIdr(lineTotal)}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeLine(line.key)}
                    disabled={lines.length <= 1 || submitting}
                    aria-label={`Remove item ${index + 1}`}
                    title={lines.length <= 1 ? "At least one item is required" : "Remove item"}
                    className="inline-flex min-h-7 min-w-7 items-center justify-center rounded-lg border border-danger-border bg-danger-soft p-1 text-danger-ink transition hover:opacity-80 disabled:opacity-35"
                  >
                    <Trash2 className="size-3.5" aria-hidden />
                  </button>
                </div>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-12 sm:items-end">
                <div className="sm:col-span-5">
                  <label
                    htmlFor={`${idPrefix}-line-product-${line.key}`}
                    className="block text-[11px] font-medium text-muted"
                  >
                    Product SKU *
                  </label>
                  <select
                    id={`${idPrefix}-line-product-${line.key}`}
                    name={`${idPrefix}_product_${line.key}`}
                    required
                    value={line.product_id}
                    onChange={(e) => handleProductChange(line.key, e.target.value)}
                    className="mt-1 w-full rounded-lg border border-line-strong bg-bg px-2.5 py-2 text-xs text-ink"
                  >
                    <option value="">Select SKU...</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.sku} — {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor={`${idPrefix}-line-uom-${line.key}`}
                    className="block text-[11px] font-medium text-muted"
                  >
                    UoM
                  </label>
                  <select
                    id={`${idPrefix}-line-uom-${line.key}`}
                    name={`${idPrefix}_uom_${line.key}`}
                    value={line.uom_name}
                    onChange={(e) => updateLine(line.key, { uom_name: e.target.value })}
                    disabled={uomOptions.length === 0}
                    className="mt-1 w-full rounded-lg border border-line-strong bg-bg px-2.5 py-2 text-xs text-ink disabled:opacity-60"
                  >
                    {uomOptions.length === 0 ? <option value="">—</option> : null}
                    {uomOptions.map((uom) => (
                      <option key={uom} value={uom}>
                        {uom}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor={`${idPrefix}-line-qty-${line.key}`}
                    className="block text-[11px] font-medium text-muted"
                  >
                    Qty *
                  </label>
                  <input
                    id={`${idPrefix}-line-qty-${line.key}`}
                    name={`${idPrefix}_qty_${line.key}`}
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    value={line.ordered_qty}
                    onChange={(e) => updateLine(line.key, { ordered_qty: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-line-strong bg-bg px-2.5 py-2 font-mono text-xs text-ink"
                  />
                </div>

                <div className="sm:col-span-3">
                  <label
                    htmlFor={`${idPrefix}-line-price-${line.key}`}
                    className="block text-[11px] font-medium text-muted"
                  >
                    Unit Price (IDR) *
                  </label>
                  <input
                    id={`${idPrefix}-line-price-${line.key}`}
                    name={`${idPrefix}_price_${line.key}`}
                    type="number"
                    min="0"
                    step="100"
                    required
                    value={line.unit_price}
                    onChange={(e) => updateLine(line.key, { unit_price: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-line-strong bg-bg px-2.5 py-2 font-mono text-xs text-ink"
                  />
                </div>
              </div>

              <div className="mt-2.5 grid gap-2.5 sm:grid-cols-12 sm:items-center">
                <div className="sm:col-span-3">
                  <label
                    htmlFor={`${idPrefix}-line-tax-${line.key}`}
                    className="block text-[11px] font-medium text-muted"
                  >
                    Tax / PPN
                  </label>
                  <select
                    id={`${idPrefix}-line-tax-${line.key}`}
                    name={`${idPrefix}_tax_${line.key}`}
                    value={
                      STANDARD_TAX_OPTIONS.find((opt) => Number(opt.value) === rate)?.value ??
                      taxValueStr
                    }
                    onChange={(e) => updateLine(line.key, { tax_rate: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-line-strong bg-bg px-2.5 py-1.5 font-mono text-[11px] text-ink"
                  >
                    {STANDARD_TAX_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                    {hasCustomTaxOption ? (
                      <option value={taxValueStr}>
                        {Math.round(rate * 10000) / 100}% (Product default)
                      </option>
                    ) : null}
                  </select>
                </div>

                {showLineNotes ? (
                  <div className="sm:col-span-9">
                    <label
                      htmlFor={`${idPrefix}-line-notes-${line.key}`}
                      className="block text-[11px] font-medium text-muted"
                    >
                      Item Notes (optional)
                    </label>
                    <input
                      id={`${idPrefix}-line-notes-${line.key}`}
                      name={`${idPrefix}_notes_${line.key}`}
                      type="text"
                      maxLength={300}
                      placeholder="Specifications, brand, or special instructions for this item"
                      value={line.notes}
                      onChange={(e) => updateLine(line.key, { notes: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-line-strong bg-bg px-2.5 py-1.5 text-[11px] text-ink"
                    />
                  </div>
                ) : null}
              </div>

              {branchStock ? (
                <p className="mt-2 font-mono text-[10px] text-muted">
                  Branch stock: {branchStock.available_qty} {product?.base_uom ?? "unit"} available ·
                  Min. reorder: {branchStock.min_reorder_level} · Avg cost:{" "}
                  {formatIdr(branchStock.avg_unit_cost)}
                </p>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
