"use client";

import type { CustomerDto, SalesOrderDto } from "@japra/api-contract";
import { useState, type FormEvent } from "react";
import {
  ErpButton,
  ErpFormField,
  ErpFormSectionCard,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/ErpFormPrimitives";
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
    <form onSubmit={handleSubmit}>
      <ErpFormSectionCard
        title="Issue Sales Invoice (Recognizes AR 1120)"
        headerBorder={false}
      >
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <ErpFormField
          htmlFor="sales-invoice-so"
          label="Source Sales Order"
          className="lg:col-span-2"
        >
          <ErpSelect
            id="sales-invoice-so"
            value={salesOrderId}
            onChange={(e) => setSalesOrderId(e.target.value)}
          >
            <option value="">-- From Confirmed/Delivered SO (Recommended) --</option>
            {orders.map((so) => (
              <option key={so.id} value={so.id}>
                {so.so_number} — {so.customer_name} ({formatIdr(so.total_amount)})
              </option>
            ))}
          </ErpSelect>
        </ErpFormField>
        <ErpFormField htmlFor="sales-invoice-due-date" label="Due Date" required>
          <ErpInput
            id="sales-invoice-due-date"
            type="date"
            required
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
          />
        </ErpFormField>
        <ErpFormField htmlFor="sales-invoice-tax-no" label="Tax Invoice (Faktur Pajak) No.">
          <ErpInput
            id="sales-invoice-tax-no"
            placeholder="Tax Invoice (Faktur Pajak) No."
            value={taxInvoiceNo}
            onChange={(e) => setTaxInvoiceNo(e.target.value)}
          />
        </ErpFormField>
        {!salesOrderId ? (
          <>
            <ErpFormField htmlFor="sales-invoice-customer" label="Customer" required>
              <ErpSelect
                id="sales-invoice-customer"
                required
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
              >
                <option value="">Select Customer (Manual Inv)...</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </ErpSelect>
            </ErpFormField>
            <ErpFormField htmlFor="sales-invoice-desc" label="Line Description" required>
              <ErpInput
                id="sales-invoice-desc"
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Line description"
              />
            </ErpFormField>
            <ErpFormField htmlFor="sales-invoice-qty" label="Qty" required>
              <ErpInput
                id="sales-invoice-qty"
                type="number"
                min="0.01"
                step="0.01"
                required
                mono
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                placeholder="Qty"
              />
            </ErpFormField>
            <ErpFormField htmlFor="sales-invoice-unit-price" label="Unit Price (IDR)" required>
              <ErpInput
                id="sales-invoice-unit-price"
                type="number"
                min="0"
                required
                mono
                value={unitPrice}
                onChange={(e) => setUnitPrice(e.target.value)}
                placeholder="Unit Price"
              />
            </ErpFormField>
          </>
        ) : null}
      </div>
        <div className="mt-4">
          <ErpButton type="submit" disabled={submitting}>
            Issue Sales Invoice
          </ErpButton>
        </div>
      </ErpFormSectionCard>
    </form>
  );
}
