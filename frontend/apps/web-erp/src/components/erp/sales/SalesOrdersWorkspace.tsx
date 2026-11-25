"use client";

import type {
  CustomerDto,
  ProductDto,
  SalesOrderDto,
} from "@japra/api-contract";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { SalesSubNav } from "@/components/erp/sales/SalesSubNav";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ErpFeedbackAlerts";
import { ErpPageHeader } from "@/components/erp/shared/ErpPageHeader";
import { useErpFeedback } from "@/components/erp/shared/useErpFeedback";
import { formatDateTimeId, formatIdr } from "@/lib/workspace/formatters";
import {
  createSalesOrder,
  fetchCustomers,
  fetchInventoryProducts,
  fetchSalesOrders,
  submitSalesOrder,
} from "@/lib/workspace/workspaceClient";

export function SalesOrdersWorkspace() {
  const { context, selectedScope } = useWorkspaceContext();
  const feedback = useErpFeedback();
  const { handleApiError } = feedback;

  const [orders, setOrders] = useState<SalesOrderDto[]>([]);
  const [customers, setCustomers] = useState<CustomerDto[]>([]);
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [customerId, setCustomerId] = useState("");
  const [productId, setProductId] = useState("");
  const [qty, setQty] = useState("5");
  const [unitPrice, setUnitPrice] = useState("100000");
  const [paymentTermsType, setPaymentTermsType] = useState<"CASH" | "CREDIT">(
    "CREDIT",
  );
  const [hasSpecialDiscount, setHasSpecialDiscount] = useState(false);
  const [notes, setNotes] = useState("");
  const [overridePendingSoId, setOverridePendingSoId] = useState<string | null>(
    null,
  );

  const branchParam = selectedScope === "ALL" ? undefined : selectedScope;
  const canMutate = Boolean(
    context &&
    (!context.user.is_tenant_admin || context.tenant?.status === "TRIAL") &&
    context.user.permissions.includes("sales.create_order"),
  );

  const loadData = useCallback(async () => {
    const [soRes, custRes, prodRes] = await Promise.all([
      fetchSalesOrders({ branch_id: branchParam }),
      fetchCustomers(),
      fetchInventoryProducts({ branch_id: branchParam }),
    ]);
    if (soRes.ok && soRes.data) setOrders(soRes.data.data);
    else handleApiError(soRes.data, "Failed to load Sales Orders.");
    if (custRes.ok && custRes.data) setCustomers(custRes.data.data);
    if (prodRes.ok && prodRes.data) setProducts(prodRes.data.data);
    setLoading(false);
  }, [branchParam, handleApiError]);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchSalesOrders({ branch_id: branchParam }),
      fetchCustomers(),
      fetchInventoryProducts({ branch_id: branchParam }),
    ]).then(([soRes, custRes, prodRes]) => {
      if (!active) return;
      if (soRes.ok && soRes.data) setOrders(soRes.data.data);
      else handleApiError(soRes.data, "Failed to load Sales Orders.");
      if (custRes.ok && custRes.data) setCustomers(custRes.data.data);
      if (prodRes.ok && prodRes.data) setProducts(prodRes.data.data);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [branchParam, handleApiError]);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    if (!customerId || !productId) return;
    feedback.clearFeedback();
    setSubmitting(true);
    const res = await createSalesOrder({
      branch_id: branchParam,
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
    setSubmitting(false);
    if (!res.ok) {
      feedback.handleApiError(res.data, "Failed to create Sales Order.");
      return;
    }
    setNotes("");
    feedback.setNotice("Sales Order draft created.");
    await loadData();
  }

  async function handleSubmitOrder(soId: string, escalateOverride = false) {
    feedback.clearFeedback();
    setSubmitting(true);
    const res = await submitSalesOrder(soId, {
      escalate_credit_override: escalateOverride,
    });
    setSubmitting(false);
    if (!res.ok) {
      const errCode =
        res.data && typeof res.data === "object" && "error" in res.data
          ? String(res.data.error)
          : "";
      if (errCode === "CREDIT_LIMIT_EXCEEDED") {
        setOverridePendingSoId(soId);
      }
      feedback.handleApiError(res.data, "Failed to submit Sales Order.");
      return;
    }
    setOverridePendingSoId(null);
    feedback.setNotice(
      res.data?.approval_item_id
        ? "Sales Order submitted to Approval Inbox and committed stock reserved."
        : "Cash Sales Order confirmed immediately and stock committed.",
    );
    await loadData();
  }

  return (
    <div className="space-y-6">
      <ErpPageHeader
        eyebrow="B2B Fulfillment"
        title="Sales Orders (SO)"
        description="Reserve available branch inventory, check customer credit limits, and trigger Approval Inbox for Credit/Special-Discount orders."
      />
      <SalesSubNav />
      <ErpFeedbackAlerts
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        errorMessage={feedback.errorMessage}
        notice={feedback.notice}
      />

      {canMutate ? (
        <form
          onSubmit={handleCreate}
          className="rounded-2xl border border-line bg-surface p-4"
        >
          <h2 className="text-sm font-semibold text-ink">
            Create Sales Order Draft
          </h2>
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
              onChange={(e) =>
                setPaymentTermsType(e.target.value as "CASH" | "CREDIT")
              }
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
              className="rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              Create Sales Order Draft
            </button>
          </div>
        </form>
      ) : null}

      {loading ? (
        <div className="rounded-2xl border border-line bg-surface p-8 text-center text-xs text-muted">
          Loading Sales Orders...
        </div>
      ) : orders.length === 0 ? (
        <div className="rounded-2xl border border-line bg-surface p-8 text-center text-xs text-muted">
          No Sales Orders found.
        </div>
      ) : (
        <div className="space-y-3">
          {orders.map((so) => (
            <div
              key={so.id}
              className="rounded-2xl border border-line bg-surface p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-mono text-xs font-semibold text-accent">
                    {so.so_number}
                  </p>
                  <p className="text-xs font-medium text-ink">
                    {so.customer_name} · {so.payment_terms_type}{" "}
                    {so.has_special_discount ? "· Special Discount" : ""} ·{" "}
                    {so.branch_name}
                  </p>
                  <p className="text-[11px] text-muted">
                    Created {formatDateTimeId(so.created_at)} by{" "}
                    {so.created_by_name ?? "Staff"}
                    {so.approved_by_name
                      ? ` · Approved by ${so.approved_by_name}`
                      : ""}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="text-right">
                    <p className="font-mono text-xs font-semibold text-ink">
                      {formatIdr(so.total_amount)}
                    </p>
                    <span className="inline-block rounded-full border border-line bg-bg px-2.5 py-0.5 font-mono text-[10px] font-semibold text-ink">
                      {so.status}
                    </span>
                  </div>
                  {canMutate && so.status === "DRAFT" ? (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handleSubmitOrder(so.id, false)}
                      className="rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                    >
                      Submit Order
                    </button>
                  ) : null}
                  {canMutate &&
                  so.status === "DRAFT" &&
                  overridePendingSoId === so.id ? (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handleSubmitOrder(so.id, true)}
                      className="rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-800"
                    >
                      Escalate Credit Override
                    </button>
                  ) : null}
                </div>
              </div>
              <div className="mt-2 space-y-1 text-xs">
                {so.lines.map((line) => (
                  <div
                    key={line.id}
                    className="flex flex-wrap justify-between gap-2 rounded-lg bg-bg/60 px-3 py-1.5"
                  >
                    <span>
                      <span className="font-mono text-accent">{line.sku}</span>{" "}
                      {line.product_name}
                    </span>
                    <span className="font-mono text-[11px] text-muted">
                      Ordered: {line.ordered_qty} · Delivered:{" "}
                      {line.delivered_qty} · {formatIdr(line.line_total)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
