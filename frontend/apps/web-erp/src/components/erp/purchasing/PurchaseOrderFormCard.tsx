"use client";

import type { ProductDto, SupplierDto } from "@japra/api-contract";
import { useState, type FormEvent } from "react";

interface PurchaseOrderFormCardProps {
  suppliers: SupplierDto[];
  products: ProductDto[];
  submitting: boolean;
  onCreate: (payload: {
    supplier_id: string;
    expected_delivery_date?: string;
    notes?: string;
    lines: Array<{ product_id: string; ordered_qty: number; unit_price: number }>;
  }) => Promise<boolean>;
}

export function PurchaseOrderFormCard({
  suppliers,
  products,
  submitting,
  onCreate,
}: PurchaseOrderFormCardProps) {
  const [supplierId, setSupplierId] = useState("");
  const [productId, setProductId] = useState("");
  const [qty, setQty] = useState("10");
  const [unitPrice, setUnitPrice] = useState("50000");
  const [deliveryDate, setDeliveryDate] = useState("");
  const [notes, setNotes] = useState("");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!supplierId || !productId) return;

    const ok = await onCreate({
      supplier_id: supplierId,
      expected_delivery_date: deliveryDate || undefined,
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
      setQty("10");
      setNotes("");
    }
  }

  return (
    <form onSubmit={handleSubmit} className="rounded-2xl border border-line bg-surface p-4">
      <h2 className="text-sm font-semibold text-ink">Create Purchase Order Draft</h2>
      <p className="mt-0.5 text-xs text-muted">
        Draft POs require Approval Inbox sign-off before Warehouse can record Goods Received (GRN).
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <select
          required
          value={supplierId}
          onChange={(e) => setSupplierId(e.target.value)}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        >
          <option value="">Select supplier...</option>
          {suppliers.map((s) => (
            <option key={s.id} value={s.id}>
              {s.code} — {s.name}
            </option>
          ))}
        </select>

        <select
          required
          value={productId}
          onChange={(e) => setProductId(e.target.value)}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        >
          <option value="">Select SKU...</option>
          {products.map((p) => (
            <option key={p.id} value={p.id}>
              {p.sku} — {p.name} ({p.base_uom})
            </option>
          ))}
        </select>

        <input
          type="number"
          min="0.01"
          step="1"
          required
          placeholder="Ordered qty"
          value={qty}
          onChange={(e) => setQty(e.target.value)}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        />

        <input
          type="number"
          min="0"
          step="100"
          required
          placeholder="Unit price (IDR)"
          value={unitPrice}
          onChange={(e) => setUnitPrice(e.target.value)}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        />

        <input
          type="date"
          value={deliveryDate}
          onChange={(e) => setDeliveryDate(e.target.value)}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        />

        <input
          placeholder="Notes (optional)"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        />
      </div>
      <div className="mt-3 flex justify-end">
        <button
          type="submit"
          disabled={submitting}
          className="rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-ink transition hover:opacity-90 disabled:opacity-50"
        >
          {submitting ? "Saving..." : "Create Draft PO"}
        </button>
      </div>
    </form>
  );
}
