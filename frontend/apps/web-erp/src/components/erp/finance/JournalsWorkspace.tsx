"use client";

import type { CoaAccountDto, JournalEntryDto, PendingManualJournalApprovalDto } from "@japra/api-contract";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { FinanceSubNav } from "@/components/erp/finance/FinanceSubNav";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ErpFeedbackAlerts";
import { ErpPageHeader } from "@/components/erp/shared/ErpPageHeader";
import { useErpFeedback } from "@/components/erp/shared/useErpFeedback";
import { formatIdr } from "@/lib/workspace/formatters";
import {
  fetchCoaAccounts,
  fetchJournals,
  reverseJournalEntry,
  submitManualJournal,
} from "@/lib/workspace/workspaceClient";

export function JournalsWorkspace() {
  const { context, selectedScope } = useWorkspaceContext();
  const feedback = useErpFeedback();
  const { handleApiError } = feedback;

  const [entries, setEntries] = useState<JournalEntryDto[]>([]);
  const [pendingManual, setPendingManual] = useState<PendingManualJournalApprovalDto[]>([]);
  const [coas, setCoas] = useState<CoaAccountDto[]>([]);
  const [sourceFilter, setSourceFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [postingDate, setPostingDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState("");
  const [debitCoaCode, setDebitCoaCode] = useState("6102");
  const [creditCoaCode, setCreditCoaCode] = useState("1101");
  const [amount, setAmount] = useState("250000");

  const [reversingId, setReversingId] = useState<string | null>(null);
  const [reverseReason, setReverseReason] = useState("");

  const branchParam = selectedScope === "ALL" ? undefined : selectedScope;
  const perms = context?.user.permissions ?? [];
  const canCreateJournal = Boolean(
    context && (!context.user.is_tenant_admin || context.tenant?.status === "TRIAL") && perms.includes("finance.journal_create"),
  );

  const loadData = useCallback(async () => {
    const [jRes, coaRes] = await Promise.all([
      fetchJournals({ branch_id: branchParam, source_type: sourceFilter || undefined }),
      fetchCoaAccounts(branchParam),
    ]);
    if (jRes.ok && jRes.data) {
      setEntries(jRes.data.data);
      setPendingManual(jRes.data.pending_manual_approvals);
    } else {
      handleApiError(jRes.data, "Failed to load General Ledger.");
    }
    if (coaRes.ok && coaRes.data) setCoas(coaRes.data.data);
    setLoading(false);
  }, [branchParam, sourceFilter, handleApiError]);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchJournals({ branch_id: branchParam, source_type: sourceFilter || undefined }),
      fetchCoaAccounts(branchParam),
    ]).then(([jRes, coaRes]) => {
      if (!active) return;
      if (jRes.ok && jRes.data) {
        setEntries(jRes.data.data);
        setPendingManual(jRes.data.pending_manual_approvals);
      } else {
        handleApiError(jRes.data, "Failed to load General Ledger.");
      }
      if (coaRes.ok && coaRes.data) setCoas(coaRes.data.data);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [branchParam, sourceFilter, handleApiError]);

  async function handleSubmitManual(e: FormEvent) {
    e.preventDefault();
    const val = Number(amount) || 0;
    if (val <= 0 || !description.trim()) return;
    feedback.clearFeedback();
    setSubmitting(true);
    const res = await submitManualJournal({
      branch_id: branchParam,
      posting_date: postingDate,
      description: description.trim(),
      lines: [
        { coa_code: debitCoaCode, debit: val, credit: 0, memo: description.trim() },
        { coa_code: creditCoaCode, debit: 0, credit: val, memo: description.trim() },
      ],
    });
    setSubmitting(false);
    if (!res.ok) {
      feedback.handleApiError(res.data, "Failed to submit manual journal.");
      return;
    }
    setDescription("");
    feedback.setNotice("Manual Journal routed to Approval Inbox (MANUAL_JOURNAL).");
    await loadData();
  }

  async function handleReverse(journalId: string) {
    if (reverseReason.trim().length < 5) return;
    feedback.clearFeedback();
    setSubmitting(true);
    const res = await reverseJournalEntry(journalId, { reason: reverseReason.trim() });
    setSubmitting(false);
    if (!res.ok) {
      feedback.handleApiError(res.data, "Failed to post reversal journal.");
      return;
    }
    setReversingId(null);
    setReverseReason("");
    feedback.setNotice(`Append-only Reversal ${res.data?.data.journal_number ?? ""} posted.`);
    await loadData();
  }

  return (
    <div className="space-y-6">
      <ErpPageHeader
        eyebrow="Append-Only General Ledger"
        title="Journals & Manual Adjustments"
        description="View immutable GL postings, submit balanced Manual Journals via Approval Inbox, and issue append-only reversals."
        actions={
          <select value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value)} className="rounded-lg border border-line-strong bg-surface px-3 py-1.5 text-xs text-ink">
            <option value="">All Sources</option>
            <option value="GRN">GRN</option>
            <option value="SALES_DO">SALES_DO</option>
            <option value="SALES_INVOICE">SALES_INVOICE</option>
            <option value="AR_RECEIPT">AR_RECEIPT</option>
            <option value="AP_BILL_VERIFY">AP_BILL_VERIFY</option>
            <option value="AP_PAYMENT">AP_PAYMENT</option>
            <option value="MANUAL">MANUAL</option>
            <option value="REVERSAL">REVERSAL</option>
            <option value="OPENING_BALANCE">OPENING_BALANCE</option>
          </select>
        }
      />
      <FinanceSubNav />
      <ErpFeedbackAlerts
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        errorMessage={feedback.errorMessage}
        notice={feedback.notice}
      />

      {canCreateJournal ? (
        <form onSubmit={handleSubmitManual} className="rounded-2xl border border-line bg-surface p-4">
          <h2 className="text-sm font-semibold text-ink">Submit Manual Journal (Approval Gated)</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <input type="date" required value={postingDate} onChange={(e) => setPostingDate(e.target.value)} className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink" />
            <select value={debitCoaCode} onChange={(e) => setDebitCoaCode(e.target.value)} className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink">
              {coas.map((c) => <option key={`dr-${c.id}`} value={c.code}>DR: {c.code} {c.name}</option>)}
            </select>
            <select value={creditCoaCode} onChange={(e) => setCreditCoaCode(e.target.value)} className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink">
              {coas.map((c) => <option key={`cr-${c.id}`} value={c.code}>CR: {c.code} {c.name}</option>)}
            </select>
            <input type="number" min="1" required value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Amount (IDR)" className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink" />
            <input required value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Journal memo / description" className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink" />
          </div>
          <button type="submit" disabled={submitting} className="mt-3 rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-white disabled:opacity-50">
            Submit Manual Journal for Approval
          </button>
        </form>
      ) : null}

      {pendingManual.length > 0 ? (
        <div className="rounded-2xl border border-line bg-surface p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">Manual Journals Awaiting Approval</h3>
          <div className="mt-2 space-y-1.5 text-xs">
            {pendingManual.map((p) => (
              <div key={p.id} className="flex flex-wrap justify-between gap-2 rounded-lg bg-bg/60 px-3 py-2">
                <span>{p.subject_reference} — {p.subject_summary} (Maker: {p.maker_name})</span>
                <span className="font-mono">{formatIdr(p.amount)} · Tier {p.tier_level} · {p.status}</span>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {loading ? (
        <div className="rounded-2xl border border-line bg-surface p-8 text-center text-xs text-muted">Loading General Ledger...</div>
      ) : entries.length === 0 ? (
        <div className="rounded-2xl border border-line bg-surface p-8 text-center text-xs text-muted">No posted journal entries found.</div>
      ) : (
        <div className="space-y-3">
          {entries.map((je) => (
            <div key={je.id} className="rounded-2xl border border-line bg-surface p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-mono text-xs font-semibold text-accent">{je.journal_number} · {je.source_type}</p>
                  <p className="text-xs font-medium text-ink">{je.description}</p>
                  <p className="text-[11px] text-muted">{je.posting_date} · {je.branch_name} {je.reversal_of_journal_id ? "· Append-Only Reversal" : ""}</p>
                </div>
                <div className="flex items-center gap-2">
                  {je.is_reversed ? (
                    <span className="rounded-full border border-line bg-bg px-2.5 py-0.5 font-mono text-[10px] text-muted">REVERSED</span>
                  ) : canCreateJournal && je.source_type !== "REVERSAL" ? (
                    <button type="button" onClick={() => setReversingId(reversingId === je.id ? null : je.id)} className="rounded-lg border border-line-strong px-2.5 py-1 text-[11px] font-medium text-ink">
                      Append Reversal
                    </button>
                  ) : null}
                </div>
              </div>
              {reversingId === je.id ? (
                <div className="mt-2 flex flex-wrap gap-2 rounded-xl border border-line bg-bg/60 p-2.5">
                  <input value={reverseReason} onChange={(e) => setReverseReason(e.target.value)} placeholder="Audit reason for reversal (min 5 chars)..." className="flex-1 rounded-lg border border-line-strong bg-surface px-2.5 py-1.5 text-xs text-ink" />
                  <button type="button" disabled={submitting} onClick={() => handleReverse(je.id)} className="rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-white">
                    Post Append-Only Reversal
                  </button>
                </div>
              ) : null}
              <div className="mt-2 space-y-1 text-xs">
                {je.lines.map((line) => (
                  <div key={line.id} className="flex justify-between gap-2 rounded bg-bg/50 px-3 py-1 font-mono text-[11px]">
                    <span className="text-ink">{line.coa_code} {line.coa_name}</span>
                    <span>
                      {line.debit > 0 ? `DR ${formatIdr(line.debit)}` : ""}
                      {line.credit > 0 ? `CR ${formatIdr(line.credit)}` : ""}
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

