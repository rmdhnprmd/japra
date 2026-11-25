"use client";

import type { ProductDto, ReturnCondition, SalesInvoiceDto } from "@japra/api-contract";
import { useState, type FormEvent } from "react";

interface CreditNoteFormCardProps {
  invoices: SalesInvoiceDto[];
  products: ProductDto[];
  submitting: boolean;
  onCreate: (payload: {
    sales_invoice_id: string;
    reason: string;
    lines: Array<{
      product_id?: string;
      return_condition: ReturnCondition;
      qty: number;
      unit_price: number;
    }>;
  }) => Promise<boolean>;
}

export function CreditNoteFormCard({
  invoices,
  products,
  submitting,
  onCreate,
}: CreditNoteFormCardProps) {
  const [invoiceId, setInvoiceId] = useState("");
  const [productId, setProductId] = useState("");
  const [returnCondition, setReturnCondition] = useState<ReturnCondition>("AVAILABLE");
  const [qty, setQty] = useState("1");
  const [unitPrice, setUnitPrice] = useState("100000");
  const [reason, setReason] = useState("");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!invoiceId || !reason.trim()) return;
    const ok = await onCreate({
      sales_invoice_id: invoiceId,
      reason: reason.trim(),
      lines: [
        {
          product_id: productId || undefined,
          return_condition: returnCondition,
          qty: Number(qty) || 1,
          unit_price: Number(unitPrice) || 0,
        },
      ],
    });
    if (ok) {
      setReason("");
    }
  }

  return (
    <form onSubmit={handleSubmit} className="rounded-2xl border border-line bg-surface p-4">
      <h2 className="text-sm font-semibold text-ink">Create Credit Note Draft</h2>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <select
          required
          value={invoiceId}
          onChange={(e) => setInvoiceId(e.target.value)}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        >
          <option value="">Select Sales Invoice...</option>
          {invoices.map((i) => (
            <option key={i.id} value={i.id}>
              {i.invoice_number} — {i.customer_name}
            </option>
          ))}
        </select>
        <select
          value={returnCondition}
          onChange={(e) => setReturnCondition(e.target.value as ReturnCondition)}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        >
          <option value="AVAILABLE">AVAILABLE (Restock to Good Inventory)</option>
          <option value="DAMAGED_QUARANTINE">DAMAGED_QUARANTINE</option>
          <option value="PRICE_ADJUSTMENT">PRICE_ADJUSTMENT</option>
        </select>
        <select
          value={productId}
          onChange={(e) => setProductId(e.target.value)}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        >
          <option value="">Product SKU (optional for price adj)...</option>
          {products.map((p) => (
            <option key={p.id} value={p.id}>
              {p.sku} — {p.name}
            </option>
          ))}
        </select>
        <input
          type="number"
          min="0.01"
          step="0.01"
          required
          value={qty}
          onChange={(e) => setQty(e.target.value)}
          placeholder="Qty"
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        />
        <input
          type="number"
          min="0"
          required
          value={unitPrice}
          onChange={(e) => setUnitPrice(e.target.value)}
          placeholder="Unit Credit Amount"
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        />
        <input
          required
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Return / adjustment reason"
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        />
      </div>
      <div className="mt-3">
        <button
          type="submit"
          disabled={submitting}
          className="rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-ink disabled:opacity-50"
        >
          Create Credit Note
        </button>
      </div>
    </form>
  );
}
