"use client";

import type { CustomerDto } from "@japra/api-contract";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { SalesSubNav } from "@/components/erp/sales/SalesSubNav";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ErpFeedbackAlerts";
import { ErpPageHeader } from "@/components/erp/shared/ErpPageHeader";
import { useErpFeedback } from "@/components/erp/shared/useErpFeedback";
import { formatIdr } from "@/lib/workspace/formatters";
import { createCustomer, fetchCustomers, updateCustomer } from "@/lib/workspace/workspaceClient";

export function CustomersWorkspace() {
  const { context, selectedScope } = useWorkspaceContext();
  const feedback = useErpFeedback();
  const { handleApiError } = feedback;

  const [customers, setCustomers] = useState<CustomerDto[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [npwp, setNpwp] = useState("");
  const [termsDays, setTermsDays] = useState("30");
  const [creditLimit, setCreditLimit] = useState("25000000");

  const [editingLimitId, setEditingLimitId] = useState<string | null>(null);
  const [proposedLimit, setProposedLimit] = useState("");

  const branchParam = selectedScope === "ALL" ? undefined : selectedScope;
  const canMutate = Boolean(
    context &&
      (!context.user.is_tenant_admin || context.tenant?.status === "TRIAL") &&
      context.user.permissions.includes("sales.create_order"),
  );

  const loadData = useCallback(async (qValue?: string) => {
    const res = await fetchCustomers(qValue);
    if (res.ok && res.data) setCustomers(res.data.data);
    else handleApiError(res.data, "Failed to load customers.");
    setLoading(false);
  }, [handleApiError]);

  useEffect(() => {
    let active = true;
    fetchCustomers().then((res) => {
      if (!active) return;
      if (res.ok && res.data) setCustomers(res.data.data);
      else handleApiError(res.data, "Failed to load customers.");
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [handleApiError]);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    feedback.clearFeedback();
    setSubmitting(true);
    const res = await createCustomer({
      branch_id: branchParam,
      code: code.trim(),
      name: name.trim(),
      contact_email: email.trim() || null,
      phone_number: phone.trim() || null,
      tax_id_npwp: npwp.trim() || null,
      payment_terms_days: Number(termsDays) || 30,
      credit_limit: Number(creditLimit) || 0,
    });
    setSubmitting(false);
    if (!res.ok) {
      feedback.handleApiError(res.data, "Failed to create customer.");
      return;
    }
    setCode("");
    setName("");
    setEmail("");
    setPhone("");
    setNpwp("");
    feedback.setNotice("Customer added to directory.");
    await loadData(search);
  }

  async function handleProposeLimit(customerId: string) {
    feedback.clearFeedback();
    setSubmitting(true);
    const res = await updateCustomer(customerId, {
      branch_id: branchParam,
      credit_limit: Number(proposedLimit) || 0,
    });
    setSubmitting(false);
    if (!res.ok) {
      feedback.handleApiError(res.data, "Failed to propose credit limit change.");
      return;
    }
    setEditingLimitId(null);
    feedback.setNotice("Credit Limit change routed to Approval Inbox.");
    await loadData(search);
  }

  return (
    <div className="space-y-6">
      <ErpPageHeader
        eyebrow="B2B Sales Directory"
        title="B2B Customers & Credit Exposure"
        description="Manage customer master records, NPWP, payment terms, and Approval-gated credit limits."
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
          <h2 className="text-sm font-semibold text-ink">Register B2B Customer</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <input required placeholder="Code (e.g. CUST-01)" value={code} onChange={(e) => setCode(e.target.value)} className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink" />
            <input required placeholder="Customer Company Name" value={name} onChange={(e) => setName(e.target.value)} className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink" />
            <input type="email" placeholder="Billing Email" value={email} onChange={(e) => setEmail(e.target.value)} className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink" />
            <input placeholder="Phone / WhatsApp" value={phone} onChange={(e) => setPhone(e.target.value)} className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink" />
            <input placeholder="Tax ID / NPWP" value={npwp} onChange={(e) => setNpwp(e.target.value)} className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink" />
            <input type="number" min="0" placeholder="Payment Terms (days)" value={termsDays} onChange={(e) => setTermsDays(e.target.value)} className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink" />
            <input type="number" min="0" step="100000" placeholder="Credit Limit (IDR)" value={creditLimit} onChange={(e) => setCreditLimit(e.target.value)} className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink" />
            <button type="submit" disabled={submitting} className="rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-white disabled:opacity-50">
              Add Customer
            </button>
          </div>
        </form>
      ) : null}

      <div className="flex gap-2">
        <input
          type="search"
          placeholder="Search customer code or name..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full max-w-sm rounded-lg border border-line-strong bg-surface px-3 py-2 text-xs text-ink"
        />
        <button type="button" onClick={() => loadData(search)} className="rounded-lg border border-line-strong bg-surface px-3 py-2 text-xs font-medium text-ink">
          Filter
        </button>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-line bg-surface p-8 text-center text-xs text-muted">Loading customers...</div>
      ) : customers.length === 0 ? (
        <div className="rounded-2xl border border-line bg-surface p-8 text-center text-xs text-muted">No B2B customers found.</div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-line bg-bg/60 font-mono text-[10.5px] uppercase text-muted">
              <tr>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Terms / NPWP</th>
                <th className="px-4 py-3 text-right">Credit Limit</th>
                <th className="px-4 py-3 text-right">Open AR</th>
                <th className="px-4 py-3 text-right">Available</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {customers.map((c) => (
                <tr key={c.id} className="hover:bg-surface-2/40">
                  <td className="px-4 py-3">
                    <p className="font-mono text-[11px] font-semibold text-accent">{c.code}</p>
                    <p className="font-medium text-ink">{c.name}</p>
                    <p className="text-[11px] text-muted">{c.contact_email ?? c.phone_number ?? "—"}</p>
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px] text-muted">
                    NET {c.payment_terms_days}d · {c.tax_id_npwp ?? "No NPWP"}
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-semibold text-ink">
                    {formatIdr(c.credit_limit)}
                    {c.credit_limit_change_status === "PENDING_APPROVAL" ? (
                      <p className="text-[10px] text-amber-600">Pending: {formatIdr(c.pending_credit_limit ?? 0)}</p>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-ink">{formatIdr(c.open_ar_balance)}</td>
                  <td className="px-4 py-3 text-right font-mono text-[var(--tint-ink-mint)]">{formatIdr(c.available_credit)}</td>
                  <td className="px-4 py-3 text-right">
                    {canMutate ? (
                      editingLimitId === c.id ? (
                        <div className="inline-flex items-center gap-1.5">
                          <input
                            type="number"
                            value={proposedLimit}
                            onChange={(e) => setProposedLimit(e.target.value)}
                            className="w-28 rounded border border-line-strong bg-bg px-2 py-1 text-right font-mono text-xs"
                          />
                          <button type="button" disabled={submitting} onClick={() => handleProposeLimit(c.id)} className="rounded bg-accent px-2.5 py-1 text-[11px] font-semibold text-white">
                            Save
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingLimitId(c.id);
                            setProposedLimit(String(c.credit_limit));
                          }}
                          className="rounded-lg border border-line-strong px-2.5 py-1 text-[11px] font-medium text-ink hover:bg-surface-2"
                        >
                          Propose Limit
                        </button>
                      )
                    ) : (
                      <span className="text-[11px] text-muted">Read-only</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

