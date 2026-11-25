"use client";

import type { CoaAccountDto } from "@japra/api-contract";
import { useState, type FormEvent } from "react";

interface ManualJournalFormCardProps {
  coas: CoaAccountDto[];
  submitting: boolean;
  onSubmit: (payload: {
    posting_date: string;
    description: string;
    lines: Array<{ coa_code: string; debit: number; credit: number; memo: string }>;
  }) => Promise<boolean>;
}

export function ManualJournalFormCard({
  coas,
  submitting,
  onSubmit,
}: ManualJournalFormCardProps) {
  const [postingDate, setPostingDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState("");
  const [debitCoaCode, setDebitCoaCode] = useState("6102");
  const [creditCoaCode, setCreditCoaCode] = useState("1101");
  const [amount, setAmount] = useState("250000");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const val = Number(amount) || 0;
    const memo = description.trim();
    if (val <= 0 || !memo) return;
    const ok = await onSubmit({
      posting_date: postingDate,
      description: memo,
      lines: [
        { coa_code: debitCoaCode, debit: val, credit: 0, memo },
        { coa_code: creditCoaCode, debit: 0, credit: val, memo },
      ],
    });
    if (ok) {
      setDescription("");
    }
  }

  return (
    <form onSubmit={handleSubmit} className="rounded-2xl border border-line bg-surface p-4">
      <h2 className="text-sm font-semibold text-ink">Submit Manual Journal (Approval Gated)</h2>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <input
          type="date"
          required
          value={postingDate}
          onChange={(e) => setPostingDate(e.target.value)}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        />
        <select
          value={debitCoaCode}
          onChange={(e) => setDebitCoaCode(e.target.value)}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        >
          {coas.map((c) => (
            <option key={`dr-${c.id}`} value={c.code}>
              DR: {c.code} {c.name}
            </option>
          ))}
        </select>
        <select
          value={creditCoaCode}
          onChange={(e) => setCreditCoaCode(e.target.value)}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        >
          {coas.map((c) => (
            <option key={`cr-${c.id}`} value={c.code}>
              CR: {c.code} {c.name}
            </option>
          ))}
        </select>
        <input
          type="number"
          min="1"
          required
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="Amount (IDR)"
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        />
        <input
          required
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Journal memo / description"
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        />
      </div>
      <button
        type="submit"
        disabled={submitting}
        className="mt-3 rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-ink disabled:opacity-50"
      >
        Submit Manual Journal for Approval
      </button>
    </form>
  );
}
