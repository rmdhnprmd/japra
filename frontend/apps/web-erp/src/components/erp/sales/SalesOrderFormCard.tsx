"use client";

import type { CustomerDto, ProductDto } from "@japra/api-contract";
import { useState, type FormEvent } from "react";
import { formatIdr } from "@/lib/workspace/formatters";

interface SalesOrderFormCardProps {
  customers: CustomerDto[];
  products: ProductDto[];
  submitting: boolean;
  onCreate: (payload: {
    customer_id: string;
    payment_terms_type: "CASH" | "CREDIT";
    has_special_discount: boolean;
    notes?: string;
    lines: Array<{ product_id: string; ordered_qty: number; unit_price: number }>;
  }) => Promise<boolean>;
}

export function SalesOrderFormCard({
  customers,
  products,
  submitting,
  onCreate,
}: SalesOrderFormCardProps) {
  const [customerId, setCustomerId] = useState("");
  const [productId, setProductId] = useState("");
  const [qty, setQty] = useState("5");
  const [unitPrice, setUnitPrice] = useState("100000");
  const [paymentTermsType, setPaymentTermsType] = useState<"CASH" | "CREDIT">("CREDIT");
  const [hasSpecialDiscount, setHasSpecialDiscount] = useState(false);
  const [notes, setNotes] = useState("");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!customerId || !productId) return;
    const ok = await onCreate({
      customer_id: customerId,
      payment_terms_type: paymentTermsType,
      has_special_discount: hasSpecialDiscount,
      notes: notes.trim() || undefined,
      lines: [
        {
          product_id: productId,
          ordered_qty: Number(qty) || 1,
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
      <h2 className="text-sm font-semibold text-ink">Create Sales Order Draft</h2>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <select
          required
          value={customerId}
          onChange={(e) => setCustomerId(e.target.value)}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        >
          <option value="">Select customer...</option>
          {customers.map((c) => (
            <option key={c.id} value={c.id}>
              {c.code} — {c.name} (Avail: {formatIdr(c.available_credit)})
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
          <option value="">Select SKU...</option>
          {products.map((p) => (
            <option key={p.id} value={p.id}>
              {p.sku} — {p.name} (Avail: {p.stocks[0]?.available_qty ?? 0})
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
        <select
          value={paymentTermsType}
          onChange={(e) => setPaymentTermsType(e.target.value as "CASH" | "CREDIT")}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        >
          <option value="CREDIT">Credit Terms (Approval Required)</option>
          <option value="CASH">Cash / Prepaid (Immediate Confirm)</option>
        </select>
        <label className="flex items-center gap-2 rounded-lg border border-line bg-bg px-3 py-2 text-xs text-ink">
          <input
            type="checkbox"
            checked={hasSpecialDiscount}
            onChange={(e) => setHasSpecialDiscount(e.target.checked)}
          />
          <span>Special Discount</span>
        </label>
        <input
          placeholder="Notes (optional)"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink lg:col-span-2"
        />
      </div>
      <div className="mt-3">
        <button
          type="submit"
          disabled={submitting}
          className="rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-ink disabled:opacity-50"
        >
          Create Sales Order Draft
        </button>
      </div>
    </form>
  );
}
