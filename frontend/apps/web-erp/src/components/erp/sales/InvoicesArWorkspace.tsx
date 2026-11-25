"use client";

import type { CashBankAccountDto, CustomerDto, SalesInvoiceDto, SalesOrderDto } from "@japra/api-contract";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { SalesSubNav } from "@/components/erp/sales/SalesSubNav";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ErpFeedbackAlerts";
import { ErpPageHeader } from "@/components/erp/shared/ErpPageHeader";
import { useErpFeedback } from "@/components/erp/shared/useErpFeedback";
import { formatIdr } from "@/lib/workspace/formatters";
import {
  createSalesInvoice,
  fetchCashBankOverview,
  fetchCustomers,
  fetchSalesInvoices,
  fetchSalesOrders,
  requestArVerification,
  verifyInvoiceAr,
} from "@/lib/workspace/workspaceClient";

export function InvoicesArWorkspace() {
  const { context, selectedScope } = useWorkspaceContext();
  const feedback = useErpFeedback();
  const { handleApiError } = feedback;

  const [invoices, setInvoices] = useState<SalesInvoiceDto[]>([]);
  const [orders, setOrders] = useState<SalesOrderDto[]>([]);
  const [customers, setCustomers] = useState<CustomerDto[]>([]);
  const [accounts, setAccounts] = useState<CashBankAccountDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [salesOrderId, setSalesOrderId] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [description, setDescription] = useState("B2B Goods Supply");
  const [qty, setQty] = useState("1");
  const [unitPrice, setUnitPrice] = useState("1000000");
  const [dueDate, setDueDate] = useState(() => new Date(Date.now() + 30 * 86400_000).toISOString().slice(0, 10));
  const [taxInvoiceNo, setTaxInvoiceNo] = useState("");

  const [verifyInvoiceId, setVerifyInvoiceId] = useState<string | null>(null);
  const [cashBankAccountId, setCashBankAccountId] = useState("");
  const [payAmount, setPayAmount] = useState("");
  const [transferRef, setTransferRef] = useState("");

  const branchParam = selectedScope === "ALL" ? undefined : selectedScope;
  const perms = context?.user.permissions ?? [];
  const canCreateInvoice = Boolean(
    context && (!context.user.is_tenant_admin || context.tenant?.status === "TRIAL") && perms.includes("sales.create_invoice"),
  );
  const canVerifyAr = Boolean(context && (context.user.is_tenant_admin || perms.includes("sales.verify_ar")));

  const loadData = useCallback(async () => {
    const [invRes, soRes, custRes, cbRes] = await Promise.all([
      fetchSalesInvoices(branchParam),
      fetchSalesOrders({ branch_id: branchParam }),
      fetchCustomers(),
      fetchCashBankOverview(branchParam),
    ]);
    if (invRes.ok && invRes.data) setInvoices(invRes.data.data);
    else handleApiError(invRes.data, "Failed to load Sales Invoices.");
    if (soRes.ok && soRes.data) setOrders(soRes.data.data.filter((o) => ["CONFIRMED", "PARTIALLY_DELIVERED", "DELIVERED"].includes(o.status)));
    if (custRes.ok && custRes.data) setCustomers(custRes.data.data);
    if (cbRes.ok && cbRes.data) setAccounts(cbRes.data.accounts.filter((a) => a.is_active !== false));
    setLoading(false);
  }, [branchParam, handleApiError]);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchSalesInvoices(branchParam),
      fetchSalesOrders({ branch_id: branchParam }),
      fetchCustomers(),
      fetchCashBankOverview(branchParam),
    ]).then(([invRes, soRes, custRes, cbRes]) => {
      if (!active) return;
      if (invRes.ok && invRes.data) setInvoices(invRes.data.data);
      else handleApiError(invRes.data, "Failed to load Sales Invoices.");
      if (soRes.ok && soRes.data) setOrders(soRes.data.data.filter((o) => ["CONFIRMED", "PARTIALLY_DELIVERED", "DELIVERED"].includes(o.status)));
      if (custRes.ok && custRes.data) setCustomers(custRes.data.data);
      if (cbRes.ok && cbRes.data) setAccounts(cbRes.data.accounts.filter((a) => a.is_active !== false));
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [branchParam, handleApiError]);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    feedback.clearFeedback();
    setSubmitting(true);
    const res = await createSalesInvoice(
      salesOrderId
        ? { branch_id: branchParam, sales_order_id: salesOrderId, due_date: dueDate, tax_invoice_no: taxInvoiceNo.trim() || undefined }
        : {
            branch_id: branchParam,
            customer_id: customerId,
            due_date: dueDate,
            tax_invoice_no: taxInvoiceNo.trim() || undefined,
            lines: [{ description: description.trim(), qty: Number(qty) || 1, unit_price: Number(unitPrice) || 0 }],
          },
    );
    setSubmitting(false);
    if (!res.ok) {
      feedback.handleApiError(res.data, "Failed to issue Sales Invoice.");
      return;
    }
    setSalesOrderId("");
    setTaxInvoiceNo("");
    feedback.setNotice("Sales Invoice issued and Accounts Receivable (1120) posted.");
    await loadData();
  }

  async function handleVerifyAr(invoiceId: string) {
    if (!cashBankAccountId || !transferRef.trim()) return;
    feedback.clearFeedback();
    setSubmitting(true);
    const res = await verifyInvoiceAr(invoiceId, {
      amount: payAmount ? Number(payAmount) : undefined,
      cash_bank_account_id: cashBankAccountId,
      transfer_reference: transferRef.trim(),
    });
    setSubmitting(false);
    if (!res.ok) {
      feedback.handleApiError(res.data, "Failed to verify AR settlement.");
      return;
    }
    setVerifyInvoiceId(null);
    setTransferRef("");
    feedback.setNotice("AR settlement verified and Cash/Bank journal posted.");
    await loadData();
  }

  async function handleRequestFallback(inv: SalesInvoiceDto) {
    feedback.clearFeedback();
    setSubmitting(true);
    const res = await requestArVerification(inv.id, {
      amount: inv.remaining_balance,
      cash_bank_account_id: cashBankAccountId || accounts[0]?.id,
      transfer_reference: transferRef.trim() || `AR-REQ-${inv.invoice_number}`,
    });
    setSubmitting(false);
    if (!res.ok) {
      feedback.handleApiError(res.data, "Failed to escalate AR verification.");
      return;
    }
    feedback.setNotice("AR Verification escalated to Tenant Admin Approval Inbox.");
    await loadData();
  }

  return (
    <div className="space-y-6">
      <ErpPageHeader
        eyebrow="Accounts Receivable & Billing"
        title="Sales Invoices & AR Verification"
        description="Accountant/Finance-exclusive billing and AR settlement verification (blocked from SO maker for strict SoD)."
      />
      <SalesSubNav />
      <ErpFeedbackAlerts
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        errorMessage={feedback.errorMessage}
        notice={feedback.notice}
      />

      {canCreateInvoice ? (
        <form onSubmit={handleCreate} className="rounded-2xl border border-line bg-surface p-4">
          <h2 className="text-sm font-semibold text-ink">Issue Sales Invoice (Recognizes AR 1120)</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <select value={salesOrderId} onChange={(e) => setSalesOrderId(e.target.value)} className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink lg:col-span-2">
              <option value="">-- From Confirmed/Delivered SO (Recommended) --</option>
              {orders.map((so) => (
                <option key={so.id} value={so.id}>{so.so_number} — {so.customer_name} ({formatIdr(so.total_amount)})</option>
              ))}
            </select>
            <input type="date" required value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink" />
            <input placeholder="Faktur Pajak / Tax Inv No." value={taxInvoiceNo} onChange={(e) => setTaxInvoiceNo(e.target.value)} className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink" />
            {!salesOrderId ? (
              <>
                <select required value={customerId} onChange={(e) => setCustomerId(e.target.value)} className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink">
                  <option value="">Select Customer (Manual Inv)...</option>
                  {customers.map((c) => <option key={c.id} value={c.id}>{c.code} — {c.name}</option>)}
                </select>
                <input required value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Line description" className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink" />
                <input type="number" min="0.01" step="0.01" required value={qty} onChange={(e) => setQty(e.target.value)} placeholder="Qty" className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink" />
                <input type="number" min="0" required value={unitPrice} onChange={(e) => setUnitPrice(e.target.value)} placeholder="Unit Price" className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink" />
              </>
            ) : null}
          </div>
          <div className="mt-3">
            <button type="submit" disabled={submitting} className="rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-white disabled:opacity-50">
              Issue Sales Invoice
            </button>
          </div>
        </form>
      ) : null}

      {loading ? (
        <div className="rounded-2xl border border-line bg-surface p-8 text-center text-xs text-muted">Loading Sales Invoices...</div>
      ) : invoices.length === 0 ? (
        <div className="rounded-2xl border border-line bg-surface p-8 text-center text-xs text-muted">No Sales Invoices issued yet.</div>
      ) : (
        <div className="space-y-3">
          {invoices.map((inv) => {
            const isOpen = ["ISSUED", "PARTIALLY_PAID"].includes(inv.status);
            const isSelfMaker = inv.created_by === context?.user.id;
            return (
              <div key={inv.id} className="rounded-2xl border border-line bg-surface p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-mono text-xs font-semibold text-accent">{inv.invoice_number}</p>
                    <p className="text-xs font-medium text-ink">
                      {inv.customer_name} {inv.so_number ? `· SO: ${inv.so_number}` : ""} · Due: {inv.due_date ?? "—"}
                    </p>
                    <p className="text-[11px] text-muted">
                      Total: {formatIdr(inv.total_amount)} · Paid: {formatIdr(inv.paid_amount)} · Credited: {formatIdr(inv.credited_amount)} · Open AR: {formatIdr(inv.remaining_balance)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full border border-line bg-bg px-2.5 py-0.5 font-mono text-[10px] font-semibold text-ink">{inv.status}</span>
                    {canVerifyAr && isOpen && !isSelfMaker ? (
                      <button type="button" onClick={() => {
                        setVerifyInvoiceId(verifyInvoiceId === inv.id ? null : inv.id);
                        setPayAmount(String(inv.remaining_balance));
                        if (!cashBankAccountId && accounts[0]) setCashBankAccountId(accounts[0].id);
                      }} className="rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-white">
                        Verify AR Settlement
                      </button>
                    ) : null}
                    {isOpen ? (
                      <button type="button" disabled={submitting} onClick={() => handleRequestFallback(inv)} className="rounded-lg border border-line-strong px-2.5 py-1.5 text-[11px] font-medium text-ink">
                        Escalate TA Fallback
                      </button>
                    ) : null}
                  </div>
                </div>
                {verifyInvoiceId === inv.id ? (
                  <div className="mt-3 grid gap-2 rounded-xl border border-line bg-bg/60 p-3 sm:grid-cols-4">
                    <select value={cashBankAccountId} onChange={(e) => setCashBankAccountId(e.target.value)} className="rounded-lg border border-line-strong bg-surface px-2.5 py-1.5 text-xs text-ink">
                      <option value="">Select Cash/Bank...</option>
                      {accounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({formatIdr(a.balance)})</option>)}
                    </select>
                    <input type="number" step="0.01" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} placeholder="Amount" className="rounded-lg border border-line-strong bg-surface px-2.5 py-1.5 text-xs text-ink" />
                    <input value={transferRef} onChange={(e) => setTransferRef(e.target.value)} placeholder="Transfer / Mutasi Ref" className="rounded-lg border border-line-strong bg-surface px-2.5 py-1.5 text-xs text-ink" />
                    <button type="button" disabled={submitting} onClick={() => handleVerifyAr(inv.id)} className="rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-white">
                      Confirm AR Receipt
                    </button>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

