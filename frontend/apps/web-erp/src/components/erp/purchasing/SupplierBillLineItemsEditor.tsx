"use client";

import type { PurchaseOrderDto, SupplierBillDto } from "@japra/api-contract";
import { Plus, Receipt, Trash2 } from "lucide-react";
import { formatIdr } from "@/lib/workspace/formatters";

export interface DraftBillLineState {
  key: string;
  purchase_order_line_id?: string;
  product_id?: string;
  description: string;
  qty: string;
  unit_price: string;
  tax_rate: string;
}

export interface DraftBillTotals {
  subtotal: number;
  tax: number;
  total: number;
}

const STANDARD_TAX_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: "0", label: "0% (Non-PPN)" },
  { value: "0.11", label: "11% (PPN)" },
  { value: "0.12", label: "12% (PPN)" },
];

export function createEmptyBillLine(key: string): DraftBillLineState {
  return {
    key,
    description: "",
    qty: "1",
    unit_price: "0",
    tax_rate: "0.11",
  };
}

export function buildDraftBillLinesFromBill(bill: SupplierBillDto): DraftBillLineState[] {
  if (bill.lines.length === 0) {
    return [createEmptyBillLine("bill-line-1")];
  }
  return bill.lines.map((line, index) => ({
    key: line.id || `bill-line-${index + 1}`,
    purchase_order_line_id: line.purchase_order_line_id ?? undefined,
    product_id: line.product_id ?? undefined,
    description: line.description,
    qty: String(line.qty),
    unit_price: String(line.unit_price),
    tax_rate: String(line.tax_rate),
  }));
}

export function buildDraftBillLinesFromPo(
  po: PurchaseOrderDto,
  startKey: number,
): { lines: DraftBillLineState[]; nextKey: number } {
  const mapped: DraftBillLineState[] = po.lines.map((line, index) => ({
    key: `bill-line-${startKey + index}`,
    purchase_order_line_id: line.id,
    product_id: line.product_id,
    description: line.sku
      ? `${line.sku} — ${line.product_name ?? "Item"}`
      : line.product_name ?? "Purchase Order Item",
    qty: String(line.received_qty > 0 ? line.received_qty : line.ordered_qty),
    unit_price: String(line.unit_price),
    tax_rate: String(line.tax_rate),
  }));
  return { lines: mapped, nextKey: startKey + mapped.length };
}

export function calculateDraftBillTotals(lines: DraftBillLineState[]): DraftBillTotals {
  return lines.reduce(
    (acc, line) => {
      const qty = Math.max(0, Number(line.qty) || 0);
      const price = Math.max(0, Number(line.unit_price) || 0);
      const rate = Math.min(1, Math.max(0, Number(line.tax_rate) || 0));
      const sub = qty * price;
      const tax = sub * rate;
      return {
        subtotal: acc.subtotal + sub,
        tax: acc.tax + tax,
        total: acc.total + sub + tax,
      };
    },
    { subtotal: 0, tax: 0, total: 0 },
  );
}

export function serializeDraftBillLines(lines: DraftBillLineState[]) {
  return lines.map((line) => ({
    purchase_order_line_id: line.purchase_order_line_id,
    product_id: line.product_id,
    description: line.description.trim(),
    qty: Math.max(0.01, Number(line.qty) || 1),
    unit_price: Math.max(0, Number(line.unit_price) || 0),
    tax_rate: Math.min(1, Math.max(0, Number(line.tax_rate) || 0)),
  }));
}

interface SupplierBillLineItemsEditorProps {
  lines: DraftBillLineState[];
  submitting: boolean;
  idPrefix: string;
  onAddLine: () => void;
  onChangeLines: (next: DraftBillLineState[]) => void;
}

export function SupplierBillLineItemsEditor({
  lines,
  submitting,
  idPrefix,
  onAddLine,
  onChangeLines,
}: SupplierBillLineItemsEditorProps) {
  function updateLine(key: string, patch: Partial<DraftBillLineState>) {
    onChangeLines(lines.map((line) => (line.key === key ? { ...line, ...patch } : line)));
  }

  function removeLine(key: string) {
    if (lines.length <= 1) return;
    onChangeLines(lines.filter((line) => line.key !== key));
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-2 border-b border-line pb-3">
        <div className="flex items-center gap-2">
          <Receipt className="size-4 text-accent" aria-hidden />
          <div>
            <h3 className="text-sm font-semibold text-ink">
              Bill Line Items ({lines.length})
            </h3>
            <p className="text-[11px] text-muted">
              Add 1–100 bill lines with quantity, unit price, and PPN rate.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onAddLine}
          disabled={submitting || lines.length >= 100}
          className="inline-flex items-center gap-1.5 rounded-lg border border-line-strong bg-bg px-3 py-1.5 text-xs font-medium text-ink transition hover:border-accent hover:bg-surface-2 disabled:opacity-50"
        >
          <Plus className="size-3.5" aria-hidden />
          <span>Add Line</span>
        </button>
      </div>

      <div className="mt-4 space-y-2.5">
        {lines.map((line, index) => {
          const qty = Math.max(0, Number(line.qty) || 0);
          const price = Math.max(0, Number(line.unit_price) || 0);
          const rate = Math.min(1, Math.max(0, Number(line.tax_rate) || 0));
          const lineTotal = qty * price * (1 + rate);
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
                  Line #{index + 1}
                </span>
                <div className="flex items-center gap-3">
                  <span className="font-mono text-[11px] font-medium text-ink">
                    Line Total: {formatIdr(lineTotal)}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeLine(line.key)}
                    disabled={lines.length <= 1 || submitting}
                    aria-label={`Remove line ${index + 1}`}
                    className="inline-flex min-h-7 min-w-7 items-center justify-center rounded-lg border border-danger-border bg-danger-soft p-1 text-danger-ink transition hover:opacity-80 disabled:opacity-35"
                  >
                    <Trash2 className="size-3.5" aria-hidden />
                  </button>
                </div>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-12 sm:items-end">
                <div className="sm:col-span-5">
                  <label
                    htmlFor={`${idPrefix}-desc-${line.key}`}
                    className="block text-[11px] font-medium text-muted"
                  >
                    Description *
                  </label>
                  <input
                    id={`${idPrefix}-desc-${line.key}`}
                    name={`${idPrefix}_desc_${line.key}`}
                    required
                    maxLength={255}
                    placeholder="Item or service description on invoice"
                    value={line.description}
                    onChange={(e) => updateLine(line.key, { description: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-line-strong bg-bg px-2.5 py-2 text-xs text-ink"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor={`${idPrefix}-qty-${line.key}`}
                    className="block text-[11px] font-medium text-muted"
                  >
                    Qty *
                  </label>
                  <input
                    id={`${idPrefix}-qty-${line.key}`}
                    name={`${idPrefix}_qty_${line.key}`}
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    value={line.qty}
                    onChange={(e) => updateLine(line.key, { qty: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-line-strong bg-bg px-2.5 py-2 font-mono text-xs text-ink"
                  />
                </div>

                <div className="sm:col-span-3">
                  <label
                    htmlFor={`${idPrefix}-price-${line.key}`}
                    className="block text-[11px] font-medium text-muted"
                  >
                    Unit Price (IDR) *
                  </label>
                  <input
                    id={`${idPrefix}-price-${line.key}`}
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

                <div className="sm:col-span-2">
                  <label
                    htmlFor={`${idPrefix}-tax-${line.key}`}
                    className="block text-[11px] font-medium text-muted"
                  >
                    PPN
                  </label>
                  <select
                    id={`${idPrefix}-tax-${line.key}`}
                    name={`${idPrefix}_tax_${line.key}`}
                    value={String(rate)}
                    onChange={(e) => updateLine(line.key, { tax_rate: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-line-strong bg-bg px-2 py-2 font-mono text-xs text-ink"
                  >
                    {STANDARD_TAX_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                    {hasCustomTaxOption ? (
                      <option value={String(rate)}>
                        {Math.round(rate * 100)}% (Custom)
                      </option>
                    ) : null}
                  </select>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
