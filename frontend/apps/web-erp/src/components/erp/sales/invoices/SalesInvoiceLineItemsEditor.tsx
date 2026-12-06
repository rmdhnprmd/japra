"use client";

import type { ProductDto, SalesOrderDto } from "@japra/api-contract";
import {
  computeDraftSalesInvoiceLineAmounts,
  type DraftSalesInvoiceLineState,
} from "@/components/erp/sales/invoices/salesInvoiceLineUtils";
import { SalesOrderLinkedLinesPreview } from "@/components/erp/sales/invoices/SalesOrderLinkedLinesPreview";
import {
  ErpFormField,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  ERP_SHEET_LINE_CONTROL_CLASS,
  ErpLineItemRowShell,
  ErpLineItemsEditorShell,
  ErpTaxRateSelect,
} from "@/components/erp/shared/line-items/ErpLineItemPrimitives";
import { formatIdr } from "@/lib/workspace/formatters";

interface SalesInvoiceLineItemsEditorProps {
  idPrefix: string;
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

/**
 * Invoice line items section for `/sales/invoices/create`.
 * Renders a read-only hairline table when billing from a confirmed Sales Order,
 * or an unboxed sheet-style multi-line editor for manual invoices.
 */
export function SalesInvoiceLineItemsEditor({
  idPrefix,
  selectedOrder,
  lines,
  products,
  submitting = false,
  onAddLine,
  onUpdateLine,
  onRemoveLine,
}: SalesInvoiceLineItemsEditorProps) {
  if (selectedOrder) {
    return <SalesOrderLinkedLinesPreview selectedOrder={selectedOrder} />;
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
      variant="sheet"
      title={`Invoice Lines (${lines.length})`}
      description="Add 1–100 manual billing lines. Pick a SKU to prefill description, price, and PPN rate."
      addDisabled={submitting || lines.length >= 100}
      onAdd={onAddLine}
    >
      {lines.map((line, index) => {
        const amounts = computeDraftSalesInvoiceLineAmounts(line);
        return (
          <ErpLineItemRowShell
            key={line.key}
            variant="sheet"
            itemLabel={`Line #${index + 1}`}
            headerMeta={
              <span className="font-mono text-[11px] text-muted tabular-nums">
                Subtotal {formatIdr(amounts.subtotal)} · PPN{" "}
                {formatIdr(amounts.taxAmount)}
              </span>
            }
            lineTotal={amounts.lineTotal}
            canRemove={lines.length > 1}
            disabled={submitting}
            removeAriaLabel={`Remove invoice line ${index + 1}`}
            removeTitle="Remove line"
            onRemove={() => onRemoveLine(line.key)}
          >
            <div className="grid gap-3 sm:grid-cols-12 sm:items-end">
              <ErpFormField
                htmlFor={`${idPrefix}-sku-${line.key}`}
                label="Product SKU (optional)"
                size="compact"
                labelTone="muted"
                className="sm:col-span-5"
              >
                <ErpSelect
                  id={`${idPrefix}-sku-${line.key}`}
                  name={`line_${index}_product_id`}
                  sizeVariant="compact"
                  disabled={submitting}
                  className={ERP_SHEET_LINE_CONTROL_CLASS}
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
                htmlFor={`${idPrefix}-desc-${line.key}`}
                label="Line Description"
                required
                size="compact"
                labelTone="muted"
                className="sm:col-span-7"
              >
                <ErpInput
                  id={`${idPrefix}-desc-${line.key}`}
                  name={`line_${index}_description`}
                  sizeVariant="compact"
                  required
                  maxLength={255}
                  disabled={submitting}
                  className={ERP_SHEET_LINE_CONTROL_CLASS}
                  value={line.description}
                  onChange={(e) =>
                    onUpdateLine(line.key, { description: e.target.value })
                  }
                  placeholder="e.g. B2B Goods Supply or Consulting Fee"
                />
              </ErpFormField>

              <ErpFormField
                htmlFor={`${idPrefix}-qty-${line.key}`}
                label="Qty"
                required
                size="compact"
                labelTone="muted"
                className="sm:col-span-3"
              >
                <ErpInput
                  id={`${idPrefix}-qty-${line.key}`}
                  name={`line_${index}_qty`}
                  sizeVariant="compact"
                  mono
                  type="number"
                  min="0.01"
                  step="0.01"
                  required
                  disabled={submitting}
                  className={`${ERP_SHEET_LINE_CONTROL_CLASS} tabular-nums`}
                  value={line.qty}
                  onChange={(e) => onUpdateLine(line.key, { qty: e.target.value })}
                />
              </ErpFormField>

              <ErpFormField
                htmlFor={`${idPrefix}-price-${line.key}`}
                label="Unit Price (IDR)"
                required
                size="compact"
                labelTone="muted"
                className="sm:col-span-5"
              >
                <ErpInput
                  id={`${idPrefix}-price-${line.key}`}
                  name={`line_${index}_unit_price`}
                  sizeVariant="compact"
                  mono
                  type="number"
                  min="0"
                  step="1"
                  required
                  disabled={submitting}
                  className={`${ERP_SHEET_LINE_CONTROL_CLASS} tabular-nums`}
                  value={line.unit_price}
                  onChange={(e) =>
                    onUpdateLine(line.key, { unit_price: e.target.value })
                  }
                />
              </ErpFormField>

              <ErpFormField
                htmlFor={`${idPrefix}-tax-${line.key}`}
                label="PPN"
                size="compact"
                labelTone="muted"
                className="sm:col-span-4"
              >
                <ErpTaxRateSelect
                  id={`${idPrefix}-tax-${line.key}`}
                  name={`line_${index}_tax_rate`}
                  taxRate={amounts.taxRate}
                  disabled={submitting}
                  className={ERP_SHEET_LINE_CONTROL_CLASS}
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
