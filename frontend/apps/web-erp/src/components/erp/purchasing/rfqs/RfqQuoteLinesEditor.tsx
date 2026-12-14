"use client";

import type { PurchaseRfqLineDto, PurchaseRfqVendorDto } from "@japra/api-contract";
import { ErpInput } from "@/components/erp/shared/forms/ErpFormPrimitives";

export function buildVendorQuoteFormDefaults(
  vendor: PurchaseRfqVendorDto,
  lines: PurchaseRfqLineDto[],
) {
  const unitPrices: Record<string, string> = {};
  for (const line of lines) {
    const existing = vendor.line_quotes.find((q) => q.rfq_line_id === line.id);
    unitPrices[line.id] = existing
      ? String(existing.quoted_unit_price)
      : line.target_unit_price !== null
        ? String(line.target_unit_price)
        : "";
  }
  return {
    supplierId: vendor.supplier_id,
    quoteStatus: (vendor.quote_status === "DECLINED" ? "DECLINED" : "QUOTED") as
      | "QUOTED"
      | "DECLINED",
    quoteRef: vendor.quote_reference ?? "",
    leadTimeDays: vendor.lead_time_days !== null ? String(vendor.lead_time_days) : "",
    paymentTerms: vendor.payment_terms_notes ?? "",
    validUntil: vendor.valid_until ?? "",
    notes: vendor.notes ?? "",
    unitPrices,
  };
}

export function RfqQuoteLinesEditor({
  lines,
  unitPrices,
  disabled,
  onChangePrice,
}: {
  lines: PurchaseRfqLineDto[];
  unitPrices: Record<string, string>;
  disabled: boolean;
  onChangePrice: (lineId: string, value: string) => void;
}) {
  return (
    <div className="max-h-56 space-y-2 overflow-y-auto rounded-xl border border-line bg-bg/40 p-3">
      {lines.map((line) => (
        <div
          key={line.id}
          className="grid items-center gap-2 border-b border-line/60 pb-2 last:border-b-0 last:pb-0 sm:grid-cols-12"
        >
          <div className="sm:col-span-7">
            <p className="truncate font-medium text-ink">{line.product_name}</p>
            <p className="font-mono text-[11px] text-muted">
              {line.sku} · Qty {line.qty_requested}
            </p>
          </div>
          <div className="sm:col-span-5">
            <ErpInput
              type="number"
              step="any"
              min="0"
              placeholder="Unit price"
              disabled={disabled}
              value={unitPrices[line.id] ?? ""}
              onChange={(e) => onChangePrice(line.id, e.target.value)}
              className="h-8 bg-surface text-xs"
            />
          </div>
        </div>
      ))}
    </div>
  );
}
