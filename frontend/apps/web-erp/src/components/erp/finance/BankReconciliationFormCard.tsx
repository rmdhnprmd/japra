"use client";

import type { CashBankAccountDto } from "@japra/api-contract";
import { useState, type FormEvent } from "react";
import { formatIdr } from "@/lib/workspace/formatters";
import type { createBankReconciliation } from "@/lib/workspace/workspaceClient";

type CreateReconciliationInput = Omit<Parameters<typeof createBankReconciliation>[0], "branch_id">;

interface BankReconciliationFormCardProps {
  accounts: CashBankAccountDto[];
  submitting: boolean;
  onCreate: (payload: CreateReconciliationInput) => Promise<boolean>;
}

export function BankReconciliationFormCard({
  accounts,
  submitting,
  onCreate,
}: BankReconciliationFormCardProps) {
  const [recAccountId, setRecAccountId] = useState("");
  const [statementDate, setStatementDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [endingBalance, setEndingBalance] = useState("");
  const [lineDesc, setLineDesc] = useState("Biaya Admin Bank");
  const [lineAmount, setLineAmount] = useState("25000");
  const [lineDir, setLineDir] = useState<"DEBIT" | "CREDIT">("DEBIT");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!recAccountId) return;
    await onCreate({
      cash_bank_account_id: recAccountId,
      statement_date: statementDate,
      statement_ending_balance: Number(endingBalance) || 0,
      lines: [
        {
          line_date: statementDate,
          description: lineDesc.trim(),
          amount: Number(lineAmount) || 1,
          direction: lineDir,
        },
      ],
    });
  }

  return (
    <form onSubmit={handleSubmit} className="rounded-2xl border border-line bg-surface p-4">
      <h2 className="text-sm font-semibold text-ink">Start Bank Reconciliation</h2>
      <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
        <select
          required
          value={recAccountId}
          onChange={(e) => setRecAccountId(e.target.value)}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        >
          <option value="">Select Bank/Cash Account...</option>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name} (Book: {formatIdr(a.balance)})
            </option>
          ))}
        </select>
        <input
          type="date"
          required
          value={statementDate}
          onChange={(e) => setStatementDate(e.target.value)}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        />
        <input
          type="number"
          required
          value={endingBalance}
          onChange={(e) => setEndingBalance(e.target.value)}
          placeholder="Statement Ending Balance"
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        />
        <input
          required
          value={lineDesc}
          onChange={(e) => setLineDesc(e.target.value)}
          placeholder="Statement line description"
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        />
        <input
          type="number"
          min="1"
          required
          value={lineAmount}
          onChange={(e) => setLineAmount(e.target.value)}
          placeholder="Line amount"
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        />
        <select
          value={lineDir}
          onChange={(e) => setLineDir(e.target.value as "DEBIT" | "CREDIT")}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        >
          <option value="DEBIT">DEBIT (Outflow / Fee)</option>
          <option value="CREDIT">CREDIT (Inflow / Interest)</option>
        </select>
      </div>
      <button
        type="submit"
        disabled={submitting}
        className="mt-3 rounded-lg bg-ink px-4 py-2 text-xs font-semibold text-bg"
      >
        Create Statement Draft
      </button>
    </form>
  );
}
