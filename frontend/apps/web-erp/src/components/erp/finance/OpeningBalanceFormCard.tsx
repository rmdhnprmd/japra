"use client";

import { useState, type FormEvent } from "react";
import type { submitOpeningBalance } from "@/lib/workspace/workspaceClient";

type OpeningBalanceInput = Omit<Parameters<typeof submitOpeningBalance>[0], "branch_id">;

interface OpeningBalanceFormCardProps {
  submitting: boolean;
  onSubmit: (payload: OpeningBalanceInput) => Promise<boolean>;
}

export function OpeningBalanceFormCard({
  submitting,
  onSubmit,
}: OpeningBalanceFormCardProps) {
  const [postingDate, setPostingDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [obDescription, setObDescription] = useState("Branch Opening Balance");
  const [obCoaCode, setObCoaCode] = useState("1101");
  const [obDebit, setObDebit] = useState("10000000");
  const [obCredit, setObCredit] = useState("0");
  const [csvContent, setCsvContent] = useState("");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const ok = await onSubmit(
      csvContent.trim()
        ? {
            posting_date: postingDate,
            description: obDescription.trim(),
            csv_content: csvContent,
          }
        : {
            posting_date: postingDate,
            description: obDescription.trim(),
            entries: [
              {
                coa_code: obCoaCode.trim(),
                debit: Number(obDebit) || 0,
                credit: Number(obCredit) || 0,
              },
            ],
          },
    );
    if (ok) {
      setCsvContent("");
    }
  }

  return (
    <form onSubmit={handleSubmit} className="rounded-2xl border border-line bg-surface p-4">
      <h2 className="text-sm font-semibold text-ink">
        Opening Balances (CSV or Single Line -&gt; 3999)
      </h2>
      <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
        <input
          type="date"
          required
          value={postingDate}
          onChange={(e) => setPostingDate(e.target.value)}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        />
        <input
          value={obDescription}
          onChange={(e) => setObDescription(e.target.value)}
          placeholder="Description"
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        />
        <input
          value={obCoaCode}
          onChange={(e) => setObCoaCode(e.target.value)}
          placeholder="COA Code (e.g. 1101)"
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        />
        <div className="grid grid-cols-2 gap-2">
          <input
            type="number"
            min="0"
            value={obDebit}
            onChange={(e) => setObDebit(e.target.value)}
            placeholder="Debit"
            className="rounded-lg border border-line-strong bg-bg px-2.5 py-2 text-xs text-ink"
          />
          <input
            type="number"
            min="0"
            value={obCredit}
            onChange={(e) => setObCredit(e.target.value)}
            placeholder="Credit"
            className="rounded-lg border border-line-strong bg-bg px-2.5 py-2 text-xs text-ink"
          />
        </div>
        <textarea
          rows={2}
          value={csvContent}
          onChange={(e) => setCsvContent(e.target.value)}
          placeholder={"Optional CSV: code,debit,credit,memo\n1101,5000000,0,Opening Cash"}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 font-mono text-[11px] text-ink sm:col-span-2"
        />
      </div>
      <button
        type="submit"
        disabled={submitting}
        className="mt-3 rounded-lg bg-ink px-4 py-2 text-xs font-semibold text-bg disabled:opacity-50"
      >
        Submit Opening Balance to TA Approval
      </button>
    </form>
  );
}
