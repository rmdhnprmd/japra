"use client";

import type { ProductDto, SalesOrderDto } from "@japra/api-contract";
import { PackageCheck } from "lucide-react";
import {
  computeDraftSalesInvoiceLineAmounts,
  type DraftSalesInvoiceLineState,
} from "@/components/erp/sales/invoices/salesInvoiceLineUtils";
import {
  ErpFormField,
  ErpFormSectionCard,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  ErpLineItemRowShell,
  ErpLineItemsEditorShell,
  ErpTaxRateSelect,
} from "@/components/erp/shared/line-items/ErpLineItemPrimitives";
import { formatGroupedNumber, formatIdr } from "@/lib/workspace/formatters";

interface SalesInvoiceLineItemsEditorProps {
  selectedOrder: SalesOrderDto | null;
  lines: DraftSalesInvoiceLineState[];
  products: ProductDto[];
  submitting?: boolean;
  onAddLine: () => void;
  onUpdateLine: (
    key: string,
    patch: Partial<DraftSalesInvoiceLineState>,
  ) => void;
  onRemoveLine: (key: string) => void;
}

export function SalesInvoiceLineItemsEditor({
  selectedOrder,
  lines,
  products,
  submitting = false,
  onAddLine,
  onUpdateLine,
  onRemoveLine,
}: SalesInvoiceLineItemsEditorProps) {
  if (selectedOrder) {
    return (
      <ErpFormSectionCard
        icon={PackageCheck}
        title={`Sales Order Lines (${selectedOrder.lines.length})`}
        description="These confirmed lines from the selected Sales Order will be billed automatically upon issuance."
      >
        <div className="mt-4 space-y-2.5">
          {selectedOrder.lines.map((line, index) => (
            <div
              key={line.id}
              className="rounded-xl border border-line bg-bg/60 p-3 text-xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <span className="font-mono text-[11px] font-semibold text-accent">
                    #{index + 1}
                    {line.sku ? ` · ${line.sku}` : ""}
                  </span>
                  <p className="mt-0.5 font-medium text-ink">
                    {line.product_name ?? "Sales Order Item"}
                  </p>
                </div>
                <span className="font-mono font-semibold text-ink">
                  {formatIdr(line.line_total)}
                </span>
              </div>
              <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted">
                <span className="font-mono">
                  Qty: {formatGroupedNumber(line.ordered_qty)} {line.uom_name}
                </span>
                <span className="font-mono">
                  Unit Price: {formatIdr(line.unit_price)}
                </span>
                {line.discount_amount > 0 ? (
                  <span className="font-mono">
                    Discount: -{formatIdr(line.discount_amount)}
                  </span>
                ) : null}
                <span className="font-mono">
                  PPN: {Math.round(line.tax_rate * 100)}%
                </span>
              </div>
            </div>
          ))}
        </div>
      </ErpFormSectionCard>
    );
  }

  function handleProductChange(key: string, nextProductId: string) {
    const product = products.find((p) => p.id === nextProductId);
    onUpdateLine(key, {
      product_id: nextProductId,
      ...(product
        ? {
            description: product.name,
            unit_price: String(Math.round(product.default_sell_price)),
            tax_rate: String(product.tax_rate),
          }
        : {}),
    });
  }

  return (
    <ErpLineItemsEditorShell
      title={`Invoice Lines (${lines.length})`}
      description="Add 1–100 manual billing lines. Optionally pick a SKU to auto-fill description, unit price, and PPN rate."
      addDisabled={submitting || lines.length >= 100}
      onAdd={onAddLine}
    >
      {lines.map((line, index) => {
        const amounts = computeDraftSalesInvoiceLineAmounts(line);
        return (
          <ErpLineItemRowShell
            key={line.key}
            itemLabel={`Line #${index + 1}`}
            lineTotal={amounts.lineTotal}
            canRemove={lines.length > 1}
            disabled={submitting}
            removeAriaLabel={`Remove invoice line ${index + 1}`}
            removeTitle="Remove line"
            onRemove={() => onRemoveLine(line.key)}
            footer={
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted">
                <span>
                  Subtotal: {formatIdr(amounts.subtotal)} · PPN:{" "}
                  {formatIdr(amounts.taxAmount)}
                </span>
              </div>
            }
          >
            <div className="grid gap-2.5 sm:grid-cols-12">
              <ErpFormField
                htmlFor={`create-inv-sku-${line.key}`}
                label="Product SKU (optional)"
                size="compact"
                labelTone="muted"
                className="sm:col-span-5"
              >
                <ErpSelect
                  id={`create-inv-sku-${line.key}`}
                  name={`line_${index}_product_id`}
                  sizeVariant="compact"
                  disabled={submitting}
                  value={line.product_id}
                  onChange={(e) => handleProductChange(line.key, e.target.value)}
                >
                  <option value="">Manual Service / Custom Line...</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.sku} — {p.name} ({formatIdr(p.default_sell_price)})
                    </option>
                  ))}
                </ErpSelect>
              </ErpFormField>

              <ErpFormField
                htmlFor={`create-inv-desc-${line.key}`}
                label="Line Description"
                required
                size="compact"
                labelTone="muted"
                className="sm:col-span-7"
              >
                <ErpInput
                  id={`create-inv-desc-${line.key}`}
                  name={`line_${index}_description`}
                  sizeVariant="compact"
                  required
                  maxLength={255}
                  disabled={submitting}
                  value={line.description}
                  onChange={(e) =>
                    onUpdateLine(line.key, { description: e.target.value })
                  }
                  placeholder="e.g. B2B Goods Supply or Consulting Fee"
                />
              </ErpFormField>

              <ErpFormField
                htmlFor={`create-inv-qty-${line.key}`}
                label="Qty"
                required
                size="compact"
                labelTone="muted"
                className="sm:col-span-3"
              >
                <ErpInput
                  id={`create-inv-qty-${line.key}`}
                  name={`line_${index}_qty`}
                  sizeVariant="compact"
                  mono
                  type="number"
                  min="0.01"
                  step="0.01"
                  required
                  disabled={submitting}
                  value={line.qty}
                  onChange={(e) => onUpdateLine(line.key, { qty: e.target.value })}
                />
              </ErpFormField>

              <ErpFormField
                htmlFor={`create-inv-price-${line.key}`}
                label="Unit Price (IDR)"
                required
                size="compact"
                labelTone="muted"
                className="sm:col-span-5"
              >
                <ErpInput
                  id={`create-inv-price-${line.key}`}
                  name={`line_${index}_unit_price`}
                  sizeVariant="compact"
                  mono
                  type="number"
                  min="0"
                  step="1"
                  required
                  disabled={submitting}
                  value={line.unit_price}
                  onChange={(e) =>
                    onUpdateLine(line.key, { unit_price: e.target.value })
                  }
                />
              </ErpFormField>

              <ErpFormField
                htmlFor={`create-inv-tax-${line.key}`}
                label="PPN"
                size="compact"
                labelTone="muted"
                className="sm:col-span-4"
              >
                <ErpTaxRateSelect
                  id={`create-inv-tax-${line.key}`}
                  name={`line_${index}_tax_rate`}
                  taxRate={amounts.taxRate}
                  onChange={(nextTaxRate) =>
                    onUpdateLine(line.key, { tax_rate: nextTaxRate })
                  }
                />
              </ErpFormField>
            </div>
          </ErpLineItemRowShell>
        );
      })}
    </ErpLineItemsEditorShell>
  );
}
