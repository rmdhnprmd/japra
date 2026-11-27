"use client";

import type { CustomerDto, SalesOrderDto } from "@japra/api-contract";
import { useState, type FormEvent } from "react";
import { formatIdr } from "@/lib/workspace/formatters";
import type { createSalesInvoice } from "@/lib/workspace/workspaceClient";

type CreateSalesInvoiceInput = Omit<Parameters<typeof createSalesInvoice>[0], "branch_id">;

interface SalesInvoiceFormCardProps {
  orders: SalesOrderDto[];
  customers: CustomerDto[];
  submitting: boolean;
  onCreate: (payload: CreateSalesInvoiceInput) => Promise<boolean>;
}

export function SalesInvoiceFormCard({
  orders,
  customers,
  submitting,
  onCreate,
}: SalesInvoiceFormCardProps) {
  const [salesOrderId, setSalesOrderId] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [description, setDescription] = useState("B2B Goods Supply");
  const [qty, setQty] = useState("1");
  const [unitPrice, setUnitPrice] = useState("1000000");
  const [dueDate, setDueDate] = useState(() =>
    new Date(Date.now() + 30 * 86400_000).toISOString().slice(0, 10),
  );
  const [taxInvoiceNo, setTaxInvoiceNo] = useState("");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const ok = await onCreate(
      salesOrderId
        ? {
            sales_order_id: salesOrderId,
            due_date: dueDate,
            tax_invoice_no: taxInvoiceNo.trim() || undefined,
          }
        : {
            customer_id: customerId,
            due_date: dueDate,
            tax_invoice_no: taxInvoiceNo.trim() || undefined,
            lines: [
              {
                description: description.trim(),
                qty: Number(qty) || 1,
                unit_price: Number(unitPrice) || 0,
              },
            ],
          },
    );
    if (ok) {
      setSalesOrderId("");
      setTaxInvoiceNo("");
    }
  }

  return (
    <form onSubmit={handleSubmit} className="rounded-2xl border border-line bg-surface p-4">
      <h2 className="text-sm font-semibold text-ink">
        Issue Sales Invoice (Recognizes AR 1120)
      </h2>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <select
          value={salesOrderId}
          onChange={(e) => setSalesOrderId(e.target.value)}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink lg:col-span-2"
        >
          <option value="">-- From Confirmed/Delivered SO (Recommended) --</option>
          {orders.map((so) => (
            <option key={so.id} value={so.id}>
              {so.so_number} — {so.customer_name} ({formatIdr(so.total_amount)})
            </option>
          ))}
        </select>
        <input
          type="date"
          required
          value={dueDate}
          onChange={(e) => setDueDate(e.target.value)}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        />
        <input
          placeholder="Tax Invoice (Faktur Pajak) No."
          value={taxInvoiceNo}
          onChange={(e) => setTaxInvoiceNo(e.target.value)}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        />
        {!salesOrderId ? (
          <>
            <select
              required
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
            >
              <option value="">Select Customer (Manual Inv)...</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} — {c.name}
                </option>
              ))}
            </select>
            <input
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Line description"
              className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
            />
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
          </>
        ) : null}
      </div>
      <div className="mt-3">
        <button
          type="submit"
          disabled={submitting}
          className="rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-ink disabled:opacity-50"
        >
          Issue Sales Invoice
        </button>
      </div>
    </form>
  );
}
