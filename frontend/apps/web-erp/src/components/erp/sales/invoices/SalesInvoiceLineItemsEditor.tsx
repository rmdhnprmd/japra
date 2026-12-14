"use client";

import type { ProductDto, SalesOrderDto } from "@japra/api-contract";
import { type DraftSalesInvoiceLineState } from "@/components/erp/sales/invoices/salesInvoiceLineUtils";
import { SalesInvoiceLineItemRow } from "@/components/erp/sales/invoices/SalesInvoiceLineItemRow";
import { SalesOrderLinkedLinesPreview } from "@/components/erp/sales/invoices/SalesOrderLinkedLinesPreview";
import { ErpLineItemsEditorShell } from "@/components/erp/shared/line-items/ErpLineItemPrimitives";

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
      {lines.map((line, index) => (
        <SalesInvoiceLineItemRow
          key={line.key}
          idPrefix={idPrefix}
          line={line}
          index={index}
          products={products}
          canRemove={lines.length > 1}
          submitting={submitting}
          onProductChange={handleProductChange}
          onUpdateLine={onUpdateLine}
          onRemoveLine={onRemoveLine}
        />
      ))}
    </ErpLineItemsEditorShell>
  );
}
