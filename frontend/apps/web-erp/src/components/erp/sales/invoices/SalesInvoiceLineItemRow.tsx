"use client";

import type { ProductDto } from "@japra/api-contract";
import { formatIdr } from "@japra/shared";
import {
  computeDraftSalesInvoiceLineAmounts,
  type DraftSalesInvoiceLineState,
} from "@/components/erp/sales/invoices/salesInvoiceLineUtils";
import {
  ErpFormField,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  ERP_SHEET_LINE_CONTROL_CLASS,
  ErpLineItemRowShell,
  ErpTaxRateSelect,
} from "@/components/erp/shared/line-items/ErpLineItemPrimitives";

interface SalesInvoiceLineItemRowProps {
  idPrefix: string;
  line: DraftSalesInvoiceLineState;
  index: number;
  products: ProductDto[];
  canRemove: boolean;
  submitting?: boolean;
  onProductChange: (key: string, nextProductId: string) => void;
  onUpdateLine: (
    key: string,
    patch: Partial<DraftSalesInvoiceLineState>,
  ) => void;
  onRemoveLine: (key: string) => void;
}

/**
 * Single manual billing row inside SalesInvoiceLineItemsEditor.
 */
export function SalesInvoiceLineItemRow({
  idPrefix,
  line,
  index,
  products,
  canRemove,
  submitting = false,
  onProductChange,
  onUpdateLine,
  onRemoveLine,
}: SalesInvoiceLineItemRowProps) {
  const amounts = computeDraftSalesInvoiceLineAmounts(line);

  return (
    <ErpLineItemRowShell
      variant="sheet"
      itemLabel={`Line #${index + 1}`}
      headerMeta={
        <span className="font-mono text-[11px] text-muted tabular-nums">
          Subtotal {formatIdr(amounts.subtotal)} · PPN{" "}
          {formatIdr(amounts.taxAmount)}
        </span>
      }
      lineTotal={amounts.lineTotal}
      canRemove={canRemove}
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
            onChange={(e) => onProductChange(line.key, e.target.value)}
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
}
