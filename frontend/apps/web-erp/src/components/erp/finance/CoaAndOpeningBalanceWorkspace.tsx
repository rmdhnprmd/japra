"use client";

import type { CoaAccountDto, CoaAccountType, OpeningBalanceSubmissionDto } from "@japra/api-contract";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { FinanceSubNav } from "@/components/erp/finance/FinanceSubNav";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ErpFeedbackAlerts";
import { ErpPageHeader } from "@/components/erp/shared/ErpPageHeader";
import { useErpFeedback } from "@/components/erp/shared/useErpFeedback";
import { formatIdr } from "@/lib/workspace/formatters";
import {
  createCoaAccount,
  fetchCoaAccounts,
  fetchOpeningBalances,
  submitOpeningBalance,
} from "@/lib/workspace/workspaceClient";

export function CoaAndOpeningBalanceWorkspace() {
  const { context, selectedScope } = useWorkspaceContext();
  const feedback = useErpFeedback();
  const { handleApiError } = feedback;

  const [accounts, setAccounts] = useState<CoaAccountDto[]>([]);
  const [submissions, setSubmissions] = useState<OpeningBalanceSubmissionDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [accountType, setAccountType] = useState<CoaAccountType>("ASSET");
  const [branchScoped, setBranchScoped] = useState(false);
  const [isClearing, setIsClearing] = useState(false);

  const [postingDate, setPostingDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [obDescription, setObDescription] = useState("Saldo Awal Cabang");
  const [obCoaCode, setObCoaCode] = useState("1101");
  const [obDebit, setObDebit] = useState("10000000");
  const [obCredit, setObCredit] = useState("0");
  const [csvContent, setCsvContent] = useState("");

  const branchParam = selectedScope === "ALL" ? undefined : selectedScope;
  const perms = context?.user.permissions ?? [];
  const canCreateCoa = Boolean(context && (perms.includes("finance.journal_create") || perms.includes("finance.period_lock")));

  const loadData = useCallback(async () => {
    const [coaRes, obRes] = await Promise.all([
      fetchCoaAccounts(branchParam),
      fetchOpeningBalances(branchParam),
    ]);
    if (coaRes.ok && coaRes.data) setAccounts(coaRes.data.data);
    else handleApiError(coaRes.data, "Failed to load COA accounts.");
    if (obRes.ok && obRes.data) setSubmissions(obRes.data.data);
    setLoading(false);
  }, [branchParam, handleApiError]);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchCoaAccounts(branchParam),
      fetchOpeningBalances(branchParam),
    ]).then(([coaRes, obRes]) => {
      if (!active) return;
      if (coaRes.ok && coaRes.data) setAccounts(coaRes.data.data);
      else handleApiError(coaRes.data, "Failed to load COA accounts.");
      if (obRes.ok && obRes.data) setSubmissions(obRes.data.data);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [branchParam, handleApiError]);

  async function handleCreateCoa(e: FormEvent) {
    e.preventDefault();
    feedback.clearFeedback();
    setSubmitting(true);
    const res = await createCoaAccount({
      branch_id: branchScoped ? branchParam ?? null : null,
      code: code.trim(),
      name: name.trim(),
      account_type: accountType,
      is_interbranch_clearing: isClearing,
    });
    setSubmitting(false);
    if (!res.ok) {
      feedback.handleApiError(res.data, "Failed to create COA account.");
      return;
    }
    setCode("");
    setName("");
    feedback.setNotice(`COA [${res.data?.data.code}] created.`);
    await loadData();
  }

  async function handleSubmitOpeningBalance(e: FormEvent) {
    e.preventDefault();
    feedback.clearFeedback();
    setSubmitting(true);
    const res = await submitOpeningBalance(
      csvContent.trim()
        ? { branch_id: branchParam, posting_date: postingDate, description: obDescription.trim(), csv_content: csvContent }
        : {
            branch_id: branchParam,
            posting_date: postingDate,
            description: obDescription.trim(),
            entries: [{ coa_code: obCoaCode.trim(), debit: Number(obDebit) || 0, credit: Number(obCredit) || 0 }],
          },
    );
    setSubmitting(false);
    if (!res.ok) {
      feedback.handleApiError(res.data, "Failed to submit opening balance.");
      return;
    }
    setCsvContent("");
    feedback.setNotice("Opening Balance auto-balanced against 3999 Opening Balance Equity and routed to Tier 2 Approval.");
    await loadData();
  }

  return (
    <div className="space-y-6">
      <ErpPageHeader
        eyebrow="General Ledger Foundation"
        title="Chart of Accounts & Opening Balances"
        description="Manage tenant & branch-unique COA accounts (e.g. 1101-BR01) and import Opening Balances balanced via 3999 Opening Balance Equity."
      />
      <FinanceSubNav />
      <ErpFeedbackAlerts
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        errorMessage={feedback.errorMessage}
        notice={feedback.notice}
      />

      {canCreateCoa ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <form onSubmit={handleCreateCoa} className="rounded-2xl border border-line bg-surface p-4">
            <h2 className="text-sm font-semibold text-ink">Add COA Account / Branch Sub-Account</h2>
            <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
              <input required placeholder="Code (e.g. 1101-BR01)" value={code} onChange={(e) => setCode(e.target.value)} className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink" />
              <input required placeholder="Account Name" value={name} onChange={(e) => setName(e.target.value)} className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink" />
              <select value={accountType} onChange={(e) => setAccountType(e.target.value as CoaAccountType)} className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink">
                <option value="ASSET">ASSET</option>
                <option value="LIABILITY">LIABILITY</option>
                <option value="EQUITY">EQUITY</option>
                <option value="REVENUE">REVENUE</option>
                <option value="COGS">COGS</option>
                <option value="EXPENSE">EXPENSE</option>
              </select>
              <label className="flex items-center gap-2 rounded-lg border border-line bg-bg px-3 py-2 text-xs text-ink">
                <input type="checkbox" checked={branchScoped} onChange={(e) => setBranchScoped(e.target.checked)} />
                <span>Scope to Active Branch</span>
              </label>
              <label className="flex items-center gap-2 rounded-lg border border-line bg-bg px-3 py-2 text-xs text-ink sm:col-span-2">
                <input type="checkbox" checked={isClearing} onChange={(e) => setIsClearing(e.target.checked)} />
                <span>Inter-Branch Clearing Account (Auto-eliminated in Consolidated Reports)</span>
              </label>
            </div>
            <button type="submit" disabled={submitting} className="mt-3 rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-white disabled:opacity-50">
              Create Account
            </button>
          </form>

          <form onSubmit={handleSubmitOpeningBalance} className="rounded-2xl border border-line bg-surface p-4">
            <h2 className="text-sm font-semibold text-ink">Opening Balances (CSV or Single Line -&gt; 3999)</h2>
            <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
              <input type="date" required value={postingDate} onChange={(e) => setPostingDate(e.target.value)} className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink" />
              <input value={obDescription} onChange={(e) => setObDescription(e.target.value)} placeholder="Description" className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink" />
              <input value={obCoaCode} onChange={(e) => setObCoaCode(e.target.value)} placeholder="COA Code (e.g. 1101)" className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink" />
              <div className="grid grid-cols-2 gap-2">
                <input type="number" min="0" value={obDebit} onChange={(e) => setObDebit(e.target.value)} placeholder="Debit" className="rounded-lg border border-line-strong bg-bg px-2.5 py-2 text-xs text-ink" />
                <input type="number" min="0" value={obCredit} onChange={(e) => setObCredit(e.target.value)} placeholder="Credit" className="rounded-lg border border-line-strong bg-bg px-2.5 py-2 text-xs text-ink" />
              </div>
              <textarea
                rows={2}
                value={csvContent}
                onChange={(e) => setCsvContent(e.target.value)}
                placeholder={"Optional CSV: code,debit,credit,memo\n1101,5000000,0,Kas Awal"}
                className="rounded-lg border border-line-strong bg-bg px-3 py-2 font-mono text-[11px] text-ink sm:col-span-2"
              />
            </div>
            <button type="submit" disabled={submitting} className="mt-3 rounded-lg bg-ink px-4 py-2 text-xs font-semibold text-bg disabled:opacity-50">
              Submit Opening Balance to TA Approval
            </button>
          </form>
        </div>
      ) : null}

      {submissions.length > 0 ? (
        <div className="rounded-2xl border border-line bg-surface p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">Recent Opening Balance Submissions</h3>
          <div className="mt-2 space-y-1.5 text-xs">
            {submissions.map((s) => (
              <div key={s.id} className="flex flex-wrap justify-between gap-2 rounded-lg bg-bg/60 px-3 py-2">
                <span>{s.subject_summary} · {s.branch_name}</span>
                <span className="font-mono">{formatIdr(s.amount)} · <strong>{s.status}</strong></span>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {loading ? (
        <div className="rounded-2xl border border-line bg-surface p-8 text-center text-xs text-muted">Loading Chart of Accounts...</div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-line bg-bg/60 font-mono text-[10.5px] uppercase text-muted">
              <tr>
                <th className="px-4 py-3">Code</th>
                <th className="px-4 py-3">Account Name</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Flags</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {accounts.map((a) => (
                <tr key={a.id} className="hover:bg-surface-2/40">
                  <td className="px-4 py-2.5 font-mono font-semibold text-accent">{a.code}</td>
                  <td className="px-4 py-2.5 text-ink">{a.name}</td>
                  <td className="px-4 py-2.5 font-mono text-[11px] text-muted">{a.account_type}</td>
                  <td className="px-4 py-2.5 font-mono text-[10.5px] text-muted">
                    {a.is_system_account ? "System" : "Custom"}
                    {a.branch_id ? " · Branch-Scoped" : ""}
                    {a.is_interbranch_clearing ? " · Interbranch Eliminated" : ""}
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

