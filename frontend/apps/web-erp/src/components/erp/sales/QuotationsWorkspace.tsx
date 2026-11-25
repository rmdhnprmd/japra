"use client";

import type { CustomerDto, ProductDto, SalesQuotationDto } from "@japra/api-contract";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { SalesSubNav } from "@/components/erp/sales/SalesSubNav";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ErpFeedbackAlerts";
import { ErpPageHeader } from "@/components/erp/shared/ErpPageHeader";
import { useErpFeedback } from "@/components/erp/shared/useErpFeedback";
import { formatIdr } from "@/lib/workspace/formatters";
import {
  convertQuotationToSalesOrder,
  createSalesQuotation,
  fetchCustomers,
  fetchInventoryProducts,
  fetchSalesQuotations,
  updateSalesQuotation,
} from "@/lib/workspace/workspaceClient";

export function QuotationsWorkspace() {
  const router = useRouter();
  const { context, selectedScope } = useWorkspaceContext();
  const feedback = useErpFeedback();
  const { handleApiError } = feedback;

  const [quotations, setQuotations] = useState<SalesQuotationDto[]>([]);
  const [customers, setCustomers] = useState<CustomerDto[]>([]);
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [customerId, setCustomerId] = useState("");
  const [productId, setProductId] = useState("");
  const [qty, setQty] = useState("5");
  const [unitPrice, setUnitPrice] = useState("100000");
  const [validUntil, setValidUntil] = useState(() => new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10));
  const [notes, setNotes] = useState("");

  const branchParam = selectedScope === "ALL" ? undefined : selectedScope;
  const canMutate = Boolean(
    context &&
      (!context.user.is_tenant_admin || context.tenant?.status === "TRIAL") &&
      context.user.permissions.includes("sales.create_order"),
  );

  const loadData = useCallback(async () => {
    const [sqRes, custRes, prodRes] = await Promise.all([
      fetchSalesQuotations(branchParam),
      fetchCustomers(),
      fetchInventoryProducts({ branch_id: branchParam }),
    ]);
    if (sqRes.ok && sqRes.data) setQuotations(sqRes.data.data);
    else handleApiError(sqRes.data, "Failed to load quotations.");
    if (custRes.ok && custRes.data) setCustomers(custRes.data.data);
    if (prodRes.ok && prodRes.data) setProducts(prodRes.data.data);
    setLoading(false);
  }, [branchParam, handleApiError]);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchSalesQuotations(branchParam),
      fetchCustomers(),
      fetchInventoryProducts({ branch_id: branchParam }),
    ]).then(([sqRes, custRes, prodRes]) => {
      if (!active) return;
      if (sqRes.ok && sqRes.data) setQuotations(sqRes.data.data);
      else handleApiError(sqRes.data, "Failed to load quotations.");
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
    const res = await createSalesQuotation({
      branch_id: branchParam,
      customer_id: customerId,
      valid_until: validUntil,
      notes: notes.trim() || undefined,
      lines: [{ product_id: productId, qty: Number(qty) || 1, unit_price: Number(unitPrice) || 0 }],
    });
    setSubmitting(false);
    if (!res.ok) {
      feedback.handleApiError(res.data, "Failed to create quotation.");
      return;
    }
    setNotes("");
    feedback.setNotice("Sales Quotation draft created.");
    await loadData();
  }

  async function handleStatusTransition(quotationId: string, status: "SENT" | "ACCEPTED" | "REJECTED") {
    feedback.clearFeedback();
    setSubmitting(true);
    const res = await updateSalesQuotation(quotationId, { status });
    setSubmitting(false);
    if (!res.ok) {
      feedback.handleApiError(res.data, "Failed to update quotation status.");
      return;
    }
    feedback.setNotice(`Quotation updated to ${status}.`);
    await loadData();
  }

  async function handleConvert(quotationId: string) {
    feedback.clearFeedback();
    setSubmitting(true);
    const res = await convertQuotationToSalesOrder(quotationId, { payment_terms_type: "CREDIT" });
    setSubmitting(false);
    if (!res.ok) {
      feedback.handleApiError(res.data, "Failed to convert quotation to Sales Order.");
      return;
    }
    feedback.setNotice(`Converted to Sales Order ${res.data?.sales_order.so_number ?? ""}.`);
    await loadData();
  }

  return (
    <div className="space-y-6">
      <ErpPageHeader
        eyebrow="B2B Sales Pipeline"
        title="Sales Quotations"
        description="Draft B2B quotes, track validity, and convert accepted quotes into Sales Orders."
      />
      <SalesSubNav />
      <ErpFeedbackAlerts
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        errorMessage={feedback.errorMessage}
        notice={feedback.notice}
      />

      {canMutate ? (
        <form onSubmit={handleCreate} className="rounded-2xl border border-line bg-surface p-4">
          <h2 className="text-sm font-semibold text-ink">Create Quotation Draft</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <select required value={customerId} onChange={(e) => setCustomerId(e.target.value)} className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink">
              <option value="">Select customer...</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>{c.code} — {c.name}</option>
              ))}
            </select>
            <select required value={productId} onChange={(e) => {
              const id = e.target.value;
              setProductId(id);
              const prod = products.find((p) => p.id === id);
              if (prod) setUnitPrice(String(prod.default_sell_price));
            }} className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink">
              <option value="">Select product SKU...</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>{p.sku} — {p.name}</option>
              ))}
            </select>
            <input type="number" min="0.01" step="0.01" required value={qty} onChange={(e) => setQty(e.target.value)} placeholder="Qty" className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink" />
            <input type="number" min="0" required value={unitPrice} onChange={(e) => setUnitPrice(e.target.value)} placeholder="Unit Price" className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink" />
            <input type="date" required value={validUntil} onChange={(e) => setValidUntil(e.target.value)} className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink" />
            <input placeholder="Notes (optional)" value={notes} onChange={(e) => setNotes(e.target.value)} className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink" />
          </div>
          <div className="mt-3">
            <button type="submit" disabled={submitting} className="rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-white disabled:opacity-50">
              Create Quotation
            </button>
          </div>
        </form>
      ) : null}

      {loading ? (
        <div className="rounded-2xl border border-line bg-surface p-8 text-center text-xs text-muted">Loading quotations...</div>
      ) : quotations.length === 0 ? (
        <div className="rounded-2xl border border-line bg-surface p-8 text-center text-xs text-muted">No Sales Quotations yet.</div>
      ) : (
        <div className="space-y-3">
          {quotations.map((sq) => (
            <div key={sq.id} className="rounded-2xl border border-line bg-surface p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-mono text-xs font-semibold text-accent">{sq.quotation_number}</p>
                  <p className="text-xs font-medium text-ink">{sq.customer_name} · Valid until {sq.valid_until ?? "—"}</p>
                  <p className="text-[11px] text-muted">{sq.branch_name} · {formatIdr(sq.total_amount)}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full border border-line bg-bg px-2.5 py-0.5 font-mono text-[10px] font-semibold text-ink">{sq.status}</span>
                  {canMutate && sq.status === "DRAFT" ? (
                    <button type="button" disabled={submitting} onClick={() => handleStatusTransition(sq.id, "SENT")} className="rounded-lg border border-line-strong px-3 py-1.5 text-xs font-medium text-ink">
                      Mark Sent
                    </button>
                  ) : null}
                  {canMutate && sq.status === "SENT" ? (
                    <button type="button" disabled={submitting} onClick={() => handleStatusTransition(sq.id, "ACCEPTED")} className="rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-white">
                      Mark Accepted
                    </button>
                  ) : null}
                  {canMutate && ["SENT", "ACCEPTED"].includes(sq.status) ? (
                    <button type="button" disabled={submitting} onClick={() => handleConvert(sq.id)} className="rounded-lg bg-ink px-3 py-1.5 text-xs font-semibold text-bg">
                      Convert to SO
                    </button>
                  ) : null}
                  {sq.status === "CONVERTED" ? (
                    <button type="button" onClick={() => router.push("/sales/orders")} className="rounded-lg border border-line px-2.5 py-1 text-[11px] font-medium text-accent">
                      View SO
                    </button>
                  ) : null}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

