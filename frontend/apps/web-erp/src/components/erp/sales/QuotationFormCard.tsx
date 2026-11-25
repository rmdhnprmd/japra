"use client";

import type { CustomerDto, ProductDto } from "@japra/api-contract";
import { useState, type FormEvent } from "react";

interface QuotationFormCardProps {
  customers: CustomerDto[];
  products: ProductDto[];
  submitting: boolean;
  onCreate: (payload: {
    customer_id: string;
    valid_until: string;
    notes?: string;
    lines: Array<{ product_id: string; qty: number; unit_price: number }>;
  }) => Promise<boolean>;
}

export function QuotationFormCard({
  customers,
  products,
  submitting,
  onCreate,
}: QuotationFormCardProps) {
  const [customerId, setCustomerId] = useState("");
  const [productId, setProductId] = useState("");
  const [qty, setQty] = useState("5");
  const [unitPrice, setUnitPrice] = useState("100000");
  const [validUntil, setValidUntil] = useState(() =>
    new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10),
  );
  const [notes, setNotes] = useState("");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!customerId || !productId) return;
    const ok = await onCreate({
      customer_id: customerId,
      valid_until: validUntil,
      notes: notes.trim() || undefined,
      lines: [
        {
          product_id: productId,
          qty: Number(qty) || 1,
          unit_price: Number(unitPrice) || 0,
        },
      ],
    });
    if (ok) {
      setNotes("");
    }
  }

  return (
    <form onSubmit={handleSubmit} className="rounded-2xl border border-line bg-surface p-4">
      <h2 className="text-sm font-semibold text-ink">Create Quotation Draft</h2>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <select
          required
          value={customerId}
          onChange={(e) => setCustomerId(e.target.value)}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        >
          <option value="">Select customer...</option>
          {customers.map((c) => (
            <option key={c.id} value={c.id}>
              {c.code} — {c.name}
            </option>
          ))}
        </select>
        <select
          required
          value={productId}
          onChange={(e) => {
            const id = e.target.value;
            setProductId(id);
            const prod = products.find((p) => p.id === id);
            if (prod) setUnitPrice(String(prod.default_sell_price));
          }}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        >
          <option value="">Select product SKU...</option>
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
          placeholder="Unit Price"
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        />
        <input
          type="date"
          required
          value={validUntil}
          onChange={(e) => setValidUntil(e.target.value)}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        />
        <input
          placeholder="Notes (optional)"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        />
      </div>
      <div className="mt-3">
        <button
          type="submit"
          disabled={submitting}
          className="rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-ink disabled:opacity-50"
        >
          Create Quotation
        </button>
      </div>
    </form>
  );
}
