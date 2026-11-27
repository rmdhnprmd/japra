"use client";

import { useState, type FormEvent } from "react";

interface CashBankAccountFormCardProps {
  submitting: boolean;
  onCreate: (payload: {
    name: string;
    account_type: "CASH" | "BANK";
    bank_name?: string;
    opening_balance: number;
  }) => Promise<boolean>;
}

export function CashBankAccountFormCard({
  submitting,
  onCreate,
}: CashBankAccountFormCardProps) {
  const [accName, setAccName] = useState("");
  const [accType, setAccType] = useState<"CASH" | "BANK">("BANK");
  const [bankName, setBankName] = useState("");
  const [openingBal, setOpeningBal] = useState("0");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const ok = await onCreate({
      name: accName.trim(),
      account_type: accType,
      bank_name: bankName.trim() || undefined,
      opening_balance: Number(openingBal) || 0,
    });
    if (ok) {
      setAccName("");
      setBankName("");
      setOpeningBal("0");
    }
  }

  return (
    <form onSubmit={handleSubmit} className="rounded-2xl border border-line bg-surface p-4">
      <h2 className="text-sm font-semibold text-ink">Create Cash / Bank Account</h2>
      <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
        <input
          required
          placeholder="Account Name (e.g., BCA Branch Account)"
          value={accName}
          onChange={(e) => setAccName(e.target.value)}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        />
        <select
          value={accType}
          onChange={(e) => setAccType(e.target.value as "CASH" | "BANK")}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        >
          <option value="BANK">BANK</option>
          <option value="CASH">CASH</option>
        </select>
        <input
          placeholder="Bank Institution (optional)"
          value={bankName}
          onChange={(e) => setBankName(e.target.value)}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        />
        <input
          type="number"
          min="0"
          value={openingBal}
          onChange={(e) => setOpeningBal(e.target.value)}
          placeholder="Opening Balance (IDR)"
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        />
      </div>
      <button
        type="submit"
        disabled={submitting}
        className="mt-3 rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-ink"
      >
        Add Account
      </button>
    </form>
  );
}
