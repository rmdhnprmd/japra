"use client";

import type { CreditNoteDto, ProductDto, ReturnCondition, SalesInvoiceDto } from "@japra/api-contract";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { SalesSubNav } from "@/components/erp/sales/SalesSubNav";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ErpFeedbackAlerts";
import { ErpPageHeader } from "@/components/erp/shared/ErpPageHeader";
import { useErpFeedback } from "@/components/erp/shared/useErpFeedback";
import { formatIdr } from "@/lib/workspace/formatters";
import {
  createCreditNote,
  fetchCreditNotes,
  fetchInventoryProducts,
  fetchSalesInvoices,
  postCreditNoteReversal,
  submitCreditNote,
} from "@/lib/workspace/workspaceClient";

export function CreditNotesWorkspace() {
  const { context, selectedScope } = useWorkspaceContext();
  const feedback = useErpFeedback();
  const { handleApiError } = feedback;

  const [notes, setNotes] = useState<CreditNoteDto[]>([]);
  const [invoices, setInvoices] = useState<SalesInvoiceDto[]>([]);
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [invoiceId, setInvoiceId] = useState("");
  const [productId, setProductId] = useState("");
  const [returnCondition, setReturnCondition] = useState<ReturnCondition>("AVAILABLE");
  const [qty, setQty] = useState("1");
  const [unitPrice, setUnitPrice] = useState("100000");
  const [reason, setReason] = useState("");

  const branchParam = selectedScope === "ALL" ? undefined : selectedScope;
  const perms = context?.user.permissions ?? [];
  const canCreate = Boolean(
    context &&
      (!context.user.is_tenant_admin || context.tenant?.status === "TRIAL") &&
      (perms.includes("sales.create_order") || perms.includes("sales.create_invoice")),
  );
  const canPost = Boolean(context && (context.user.is_tenant_admin || perms.includes("sales.verify_ar") || perms.includes("sales.create_invoice")));

  const loadData = useCallback(async () => {
    const [cnRes, invRes, prodRes] = await Promise.all([
      fetchCreditNotes(branchParam),
      fetchSalesInvoices(branchParam),
      fetchInventoryProducts({ branch_id: branchParam }),
    ]);
    if (cnRes.ok && cnRes.data) setNotes(cnRes.data.data);
    else handleApiError(cnRes.data, "Failed to load Credit Notes.");
    if (invRes.ok && invRes.data) setInvoices(invRes.data.data.filter((i) => !["DRAFT", "VOIDED"].includes(i.status)));
    if (prodRes.ok && prodRes.data) setProducts(prodRes.data.data);
    setLoading(false);
  }, [branchParam, handleApiError]);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchCreditNotes(branchParam),
      fetchSalesInvoices(branchParam),
      fetchInventoryProducts({ branch_id: branchParam }),
    ]).then(([cnRes, invRes, prodRes]) => {
      if (!active) return;
      if (cnRes.ok && cnRes.data) setNotes(cnRes.data.data);
      else handleApiError(cnRes.data, "Failed to load Credit Notes.");
      if (invRes.ok && invRes.data) setInvoices(invRes.data.data.filter((i) => !["DRAFT", "VOIDED"].includes(i.status)));
      if (prodRes.ok && prodRes.data) setProducts(prodRes.data.data);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [branchParam, handleApiError]);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    if (!invoiceId || !reason.trim()) return;
    feedback.clearFeedback();
    setSubmitting(true);
    const res = await createCreditNote({
      branch_id: branchParam,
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
    setSubmitting(false);
    if (!res.ok) {
      feedback.handleApiError(res.data, "Failed to create Credit Note.");
      return;
    }
    setReason("");
    feedback.setNotice("Credit Note draft created.");
    await loadData();
  }

  async function handleSubmitCn(cnId: string) {
    feedback.clearFeedback();
    setSubmitting(true);
    const res = await submitCreditNote(cnId);
    setSubmitting(false);
    if (!res.ok) {
      feedback.handleApiError(res.data, "Failed to submit Credit Note.");
      return;
    }
    feedback.setNotice("Credit Note submitted to Approval Inbox.");
    await loadData();
  }

  async function handlePostReversal(cnId: string) {
    feedback.clearFeedback();
    setSubmitting(true);
    const res = await postCreditNoteReversal(cnId);
    setSubmitting(false);
    if (!res.ok) {
      feedback.handleApiError(res.data, "Failed to post Credit Note AR reversal.");
      return;
    }
    feedback.setNotice("Credit Note AR reversal posted (Debit 4102 Sales Returns, Credit 1120 AR).");
    await loadData();
  }

  return (
    <div className="space-y-6">
      <ErpPageHeader
        eyebrow="Sales Returns & Adjustments"
        title="Credit Notes"
        description="Submit return/price-adjustment Credit Notes for approval, Warehouse return stock receipt, and Accountant AR reversal."
      />
      <SalesSubNav />
      <ErpFeedbackAlerts
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        errorMessage={feedback.errorMessage}
        notice={feedback.notice}
      />

      {canCreate ? (
        <form onSubmit={handleCreate} className="rounded-2xl border border-line bg-surface p-4">
          <h2 className="text-sm font-semibold text-ink">Create Credit Note Draft</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <select required value={invoiceId} onChange={(e) => setInvoiceId(e.target.value)} className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink">
              <option value="">Select Sales Invoice...</option>
              {invoices.map((i) => <option key={i.id} value={i.id}>{i.invoice_number} — {i.customer_name}</option>)}
            </select>
            <select value={returnCondition} onChange={(e) => setReturnCondition(e.target.value as ReturnCondition)} className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink">
              <option value="AVAILABLE">AVAILABLE (Restock to Good Inventory)</option>
              <option value="DAMAGED_QUARANTINE">DAMAGED_QUARANTINE</option>
              <option value="PRICE_ADJUSTMENT">PRICE_ADJUSTMENT</option>
            </select>
            <select value={productId} onChange={(e) => setProductId(e.target.value)} className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink">
              <option value="">Product SKU (optional for price adj)...</option>
              {products.map((p) => <option key={p.id} value={p.id}>{p.sku} — {p.name}</option>)}
            </select>
            <input type="number" min="0.01" step="0.01" required value={qty} onChange={(e) => setQty(e.target.value)} placeholder="Qty" className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink" />
            <input type="number" min="0" required value={unitPrice} onChange={(e) => setUnitPrice(e.target.value)} placeholder="Unit Credit Amount" className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink" />
            <input required value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Return / adjustment reason" className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink" />
          </div>
          <div className="mt-3">
            <button type="submit" disabled={submitting} className="rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-white disabled:opacity-50">
              Create Credit Note
            </button>
          </div>
        </form>
      ) : null}

      {loading ? (
        <div className="rounded-2xl border border-line bg-surface p-8 text-center text-xs text-muted">Loading Credit Notes...</div>
      ) : notes.length === 0 ? (
        <div className="rounded-2xl border border-line bg-surface p-8 text-center text-xs text-muted">No Credit Notes found.</div>
      ) : (
        <div className="space-y-3">
          {notes.map((cn) => (
            <div key={cn.id} className="rounded-2xl border border-line bg-surface p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-mono text-xs font-semibold text-accent">{cn.cn_number}</p>
                  <p className="text-xs font-medium text-ink">Invoice {cn.invoice_number} · {cn.customer_name} · {formatIdr(cn.total_amount)}</p>
                  <p className="text-[11px] text-muted">Reason: {cn.reason} · Return Received: {cn.return_received_at ? "Yes" : "Pending"}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full border border-line bg-bg px-2.5 py-0.5 font-mono text-[10px] font-semibold text-ink">{cn.status}</span>
                  {canCreate && cn.status === "DRAFT" ? (
                    <button type="button" disabled={submitting} onClick={() => handleSubmitCn(cn.id)} className="rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-white">
                      Submit for Approval
                    </button>
                  ) : null}
                  {canPost && cn.status === "APPROVED" ? (
                    <button type="button" disabled={submitting} onClick={() => handlePostReversal(cn.id)} className="rounded-lg bg-ink px-3 py-1.5 text-xs font-semibold text-bg">
                      Post AR Reversal GL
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

