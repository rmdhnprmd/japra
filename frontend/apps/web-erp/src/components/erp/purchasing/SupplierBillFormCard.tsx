"use client";

import type { PurchaseOrderDto, SupplierDto } from "@japra/api-contract";
import { useState, type FormEvent } from "react";

interface SupplierBillFormCardProps {
  suppliers: SupplierDto[];
  orders: PurchaseOrderDto[];
  submitting: boolean;
  onCreate: (payload: {
    supplier_id: string;
    purchase_order_id?: string;
    vendor_invoice_no?: string;
    tax_invoice_no?: string;
    due_date: string;
    lines: Array<{ description: string; qty: number; unit_price: number }>;
  }) => Promise<boolean>;
}

export function SupplierBillFormCard({
  suppliers,
  orders,
  submitting,
  onCreate,
}: SupplierBillFormCardProps) {
  const [supplierId, setSupplierId] = useState("");
  const [poId, setPoId] = useState("");
  const [vendorInvoiceNo, setVendorInvoiceNo] = useState("");
  const [taxInvoiceNo, setTaxInvoiceNo] = useState("");
  const [dueDate, setDueDate] = useState(() => new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10));
  const [description, setDescription] = useState("");
  const [qty, setQty] = useState("1");
  const [unitPrice, setUnitPrice] = useState("100000");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!supplierId || !description.trim()) return;

    const ok = await onCreate({
      supplier_id: supplierId,
      purchase_order_id: poId || undefined,
      vendor_invoice_no: vendorInvoiceNo.trim() || undefined,
      tax_invoice_no: taxInvoiceNo.trim() || undefined,
      due_date: dueDate,
      lines: [{ description: description.trim(), qty: Number(qty) || 1, unit_price: Number(unitPrice) || 0 }],
    });

    if (ok) {
      setVendorInvoiceNo("");
      setTaxInvoiceNo("");
      setDescription("");
    }
  }

  return (
    <form onSubmit={handleSubmit} className="rounded-2xl border border-line bg-surface p-4">
      <h2 className="text-sm font-semibold text-ink">Create Supplier Bill Draft</h2>
      <p className="mt-0.5 text-xs text-muted">
        Draft bills are handed off to Finance / Accountant for 3-Way Match Verification (PO vs GRN vs Bill).
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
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
          value={poId}
          onChange={(e) => setPoId(e.target.value)}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        >
          <option value="">Link PO (optional)...</option>
          {orders.map((po) => (
            <option key={po.id} value={po.id}>
              {po.po_number} ({po.status})
            </option>
          ))}
        </select>

        <input
          placeholder="Vendor Invoice No."
          value={vendorInvoiceNo}
          onChange={(e) => setVendorInvoiceNo(e.target.value)}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        />

        <input
          placeholder="Faktur Pajak No. (optional)"
          value={taxInvoiceNo}
          onChange={(e) => setTaxInvoiceNo(e.target.value)}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        />

        <input
          required
          placeholder="Line item description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        />

        <input
          type="number"
          min="0.01"
          step="1"
          required
          placeholder="Qty"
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
          required
          value={dueDate}
          onChange={(e) => setDueDate(e.target.value)}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        />
      </div>
      <div className="mt-3 flex justify-end">
        <button
          type="submit"
          disabled={submitting}
          className="rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-ink transition hover:opacity-90 disabled:opacity-50"
        >
          {submitting ? "Saving..." : "Create Bill Draft"}
        </button>
      </div>
    </form>
  );
}
