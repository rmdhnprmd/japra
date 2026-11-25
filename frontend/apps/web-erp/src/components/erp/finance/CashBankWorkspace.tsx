"use client";

import type { BankReconciliationDto, CashBankAccountDto } from "@japra/api-contract";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { FinanceSubNav } from "@/components/erp/finance/FinanceSubNav";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ErpFeedbackAlerts";
import { ErpPageHeader } from "@/components/erp/shared/ErpPageHeader";
import { useErpFeedback } from "@/components/erp/shared/useErpFeedback";
import { formatIdr } from "@/lib/workspace/formatters";
import {
  createBankReconciliation,
  createCashBankAccount,
  fetchCashBankOverview,
  matchBankReconciliation,
} from "@/lib/workspace/workspaceClient";

export function CashBankWorkspace() {
  const { context, selectedScope } = useWorkspaceContext();
  const feedback = useErpFeedback();
  const { handleApiError } = feedback;

  const [accounts, setAccounts] = useState<CashBankAccountDto[]>([]);
  const [reconciliations, setReconciliations] = useState<BankReconciliationDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [accName, setAccName] = useState("");
  const [accType, setAccType] = useState<"CASH" | "BANK">("BANK");
  const [bankName, setBankName] = useState("");
  const [openingBal, setOpeningBal] = useState("0");

  const [recAccountId, setRecAccountId] = useState("");
  const [statementDate, setStatementDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [endingBalance, setEndingBalance] = useState("");
  const [lineDesc, setLineDesc] = useState("Biaya Admin Bank");
  const [lineAmount, setLineAmount] = useState("25000");
  const [lineDir, setLineDir] = useState<"DEBIT" | "CREDIT">("DEBIT");

  const branchParam = selectedScope === "ALL" ? undefined : selectedScope;
  const perms = context?.user.permissions ?? [];
  const canMutate = Boolean(
    context &&
      (!context.user.is_tenant_admin || context.tenant?.status === "TRIAL") &&
      (perms.includes("finance.reconcile_bank") || perms.includes("finance.journal_create")),
  );

  const loadData = useCallback(async () => {
    const res = await fetchCashBankOverview(branchParam);
    if (res.ok && res.data) {
      setAccounts(res.data.accounts);
      setReconciliations(res.data.reconciliations);
    } else {
      handleApiError(res.data, "Failed to load Cash & Bank accounts.");
    }
    setLoading(false);
  }, [branchParam, handleApiError]);

  useEffect(() => {
    let active = true;
    fetchCashBankOverview(branchParam).then((res) => {
      if (!active) return;
      if (res.ok && res.data) {
        setAccounts(res.data.accounts);
        setReconciliations(res.data.reconciliations);
      } else {
        handleApiError(res.data, "Failed to load Cash & Bank accounts.");
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [branchParam, handleApiError]);

  async function handleCreateAccount(e: FormEvent) {
    e.preventDefault();
    feedback.clearFeedback();
    setSubmitting(true);
    const res = await createCashBankAccount({
      branch_id: branchParam,
      name: accName.trim(),
      account_type: accType,
      bank_name: bankName.trim() || undefined,
      opening_balance: Number(openingBal) || 0,
    });
    setSubmitting(false);
    if (!res.ok) {
      feedback.handleApiError(res.data, "Failed to create Cash/Bank account.");
      return;
    }
    setAccName("");
    setBankName("");
    setOpeningBal("0");
    feedback.setNotice(`Cash/Bank account ${res.data?.data.name ?? ""} created.`);
    await loadData();
  }

  async function handleCreateRec(e: FormEvent) {
    e.preventDefault();
    if (!recAccountId) return;
    feedback.clearFeedback();
    setSubmitting(true);
    const res = await createBankReconciliation({
      branch_id: branchParam,
      cash_bank_account_id: recAccountId,
      statement_date: statementDate,
      statement_ending_balance: Number(endingBalance) || 0,
      lines: [{ line_date: statementDate, description: lineDesc.trim(), amount: Number(lineAmount) || 1, direction: lineDir }],
    });
    setSubmitting(false);
    if (!res.ok) {
      feedback.handleApiError(res.data, "Failed to create bank reconciliation.");
      return;
    }
    feedback.setNotice("Bank Reconciliation statement created.");
    await loadData();
  }

  async function handleCompleteMatch(rec: BankReconciliationDto) {
    feedback.clearFeedback();
    setSubmitting(true);
    const matches = rec.lines.map((l) => ({ statement_line_id: l.id, journal_entry_id: null }));
    const res = await matchBankReconciliation(rec.id, {
      matches,
      create_adjustment_for_diff: Math.abs(rec.difference_amount) >= 0.01,
      adjustment_notes: `Bank statement adjustment ${rec.reconciliation_number}`,
    });
    setSubmitting(false);
    if (!res.ok) {
      feedback.handleApiError(res.data, "Failed to match bank reconciliation.");
      return;
    }
    feedback.setNotice(
      res.data?.approval_item_id
        ? "Reconciliation variance submitted to Approval Inbox (BANK_RECONCILIATION_ADJ)."
        : "Bank Statement reconciled with zero variance.",
    );
    await loadData();
  }

  return (
    <div className="space-y-6">
      <ErpPageHeader
        eyebrow="Treasury & Mutasi Bank"
        title="Cash, Bank & Reconciliations"
        description="Manage branch Cash registers and Bank accounts, import statement lines, and reconcile variances."
      />
      <FinanceSubNav />
      <ErpFeedbackAlerts
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        errorMessage={feedback.errorMessage}
        notice={feedback.notice}
      />

      {canMutate ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <form onSubmit={handleCreateAccount} className="rounded-2xl border border-line bg-surface p-4">
            <h2 className="text-sm font-semibold text-ink">Create Cash / Bank Account</h2>
            <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
              <input required placeholder="Account Name (e.g. BCA Cabang)" value={accName} onChange={(e) => setAccName(e.target.value)} className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink" />
              <select value={accType} onChange={(e) => setAccType(e.target.value as "CASH" | "BANK")} className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink">
                <option value="BANK">BANK</option>
                <option value="CASH">CASH</option>
              </select>
              <input placeholder="Bank Institution (optional)" value={bankName} onChange={(e) => setBankName(e.target.value)} className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink" />
              <input type="number" min="0" value={openingBal} onChange={(e) => setOpeningBal(e.target.value)} placeholder="Opening Balance (IDR)" className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink" />
            </div>
            <button type="submit" disabled={submitting} className="mt-3 rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-white">Add Account</button>
          </form>

          <form onSubmit={handleCreateRec} className="rounded-2xl border border-line bg-surface p-4">
            <h2 className="text-sm font-semibold text-ink">Start Bank Reconciliation</h2>
            <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
              <select required value={recAccountId} onChange={(e) => setRecAccountId(e.target.value)} className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink">
                <option value="">Select Bank/Cash Account...</option>
                {accounts.map((a) => <option key={a.id} value={a.id}>{a.name} (Book: {formatIdr(a.balance)})</option>)}
              </select>
              <input type="date" required value={statementDate} onChange={(e) => setStatementDate(e.target.value)} className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink" />
              <input type="number" required value={endingBalance} onChange={(e) => setEndingBalance(e.target.value)} placeholder="Statement Ending Balance" className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink" />
              <input required value={lineDesc} onChange={(e) => setLineDesc(e.target.value)} placeholder="Statement line description" className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink" />
              <input type="number" min="1" required value={lineAmount} onChange={(e) => setLineAmount(e.target.value)} placeholder="Line amount" className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink" />
              <select value={lineDir} onChange={(e) => setLineDir(e.target.value as "DEBIT" | "CREDIT")} className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink">
                <option value="DEBIT">DEBIT (Outflow / Fee)</option>
                <option value="CREDIT">CREDIT (Inflow / Interest)</option>
              </select>
            </div>
            <button type="submit" disabled={submitting} className="mt-3 rounded-lg bg-ink px-4 py-2 text-xs font-semibold text-bg">Create Statement Draft</button>
          </form>
        </div>
      ) : null}

      {loading ? (
        <div className="rounded-2xl border border-line bg-surface p-8 text-center text-xs text-muted">Loading Cash &amp; Bank...</div>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {accounts.map((a) => (
              <div key={a.id} className="rounded-2xl border border-line bg-surface p-4">
                <p className="font-mono text-[10.5px] text-muted">{a.account_type} · COA {a.coa_code}</p>
                <p className="mt-1 text-sm font-semibold text-ink">{a.name}</p>
                <p className="mt-1 font-mono text-lg font-bold text-accent">{formatIdr(a.balance)}</p>
                <p className="mt-1 text-[11px] text-muted">{a.branch_name}</p>
              </div>
            ))}
          </div>

          <div className="space-y-2">
            {reconciliations.map((rec) => (
              <div key={rec.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-4 text-xs">
                <div>
                  <p className="font-mono font-semibold text-accent">{rec.reconciliation_number} · {rec.account_name}</p>
                  <p className="text-muted">
                    Statement: {formatIdr(rec.statement_ending_balance)} vs Book: {formatIdr(rec.book_balance_snapshot)} · Diff: {formatIdr(rec.difference_amount)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full border border-line bg-bg px-2.5 py-0.5 font-mono text-[10px] font-semibold text-ink">{rec.status}</span>
                  {canMutate && rec.status === "DRAFT" ? (
                    <button type="button" disabled={submitting} onClick={() => handleCompleteMatch(rec)} className="rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-white">
                      {Math.abs(rec.difference_amount) >= 0.01 ? "Match & Escalate Adj" : "Reconcile"}
                    </button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

