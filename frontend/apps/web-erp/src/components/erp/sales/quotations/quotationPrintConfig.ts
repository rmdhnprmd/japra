import type { SalesQuotationDto } from "@japra/api-contract";
import type { PrintTableColumn, PrintTotalRow } from "@/components/erp/shared/print/ErpPrintDocumentPrimitives";
import {
  createPrintCurrencyColumn,
  createPrintIndexColumn,
  createPrintQtyColumn,
  createPrintSkuDescriptionColumn,
  createPrintTaxColumn,
} from "@/components/erp/shared/print/erpPrintColumns";
import { formatIdr } from "@/lib/workspace/formatters";

type QuotationLine = SalesQuotationDto["lines"][number];

export const QUOTATION_PRINT_COLUMNS: readonly PrintTableColumn<QuotationLine>[] = [
  createPrintIndexColumn(),
  createPrintSkuDescriptionColumn({
    getTitle: (line) => line.product_name ?? "Item",
    getSku: (line) => line.sku,
  }),
  createPrintQtyColumn((line) => `${line.qty} ${line.uom_name}`),
  createPrintCurrencyColumn({
    header: "Unit Price",
    getAmount: (line) => line.unit_price,
  }),
  createPrintCurrencyColumn({
    header: "Disc",
    getAmount: (line) => line.discount_amount,
    tone: "muted",
    zeroPlaceholder: "-",
  }),
  createPrintTaxColumn((line) => line.tax_rate),
  createPrintCurrencyColumn({
    header: "Line Total",
    getAmount: (line) => line.line_total,
    tone: "bold",
  }),
];

export function buildQuotationTotalRows(
  grossSubtotal: number,
  discountTotal: number,
  taxAmount: number,
): PrintTotalRow[] {
  return [
    { label: "Subtotal", value: formatIdr(grossSubtotal) },
    ...(discountTotal > 0
      ? [
          {
            label: "Discount",
            value: `-${formatIdr(discountTotal)}`,
            valueClassName: "text-rose-700",
          },
        ]
      : []),
    { label: "PPN / Tax", value: formatIdr(taxAmount) },
  ];
}
