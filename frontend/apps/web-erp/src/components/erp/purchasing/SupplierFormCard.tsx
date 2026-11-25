"use client";

import { useState, type FormEvent } from "react";

interface SupplierFormCardProps {
  submitting: boolean;
  onCreate: (payload: {
    code: string;
    name: string;
    contact_email?: string;
    phone_number?: string;
    tax_id_npwp?: string;
    payment_terms_days: number;
    bank_code?: string;
    bank_account_number?: string;
    bank_account_holder?: string;
  }) => Promise<boolean>;
}

export function SupplierFormCard({ submitting, onCreate }: SupplierFormCardProps) {
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [npwp, setNpwp] = useState("");
  const [terms, setTerms] = useState("30");
  const [bankCode, setBankCode] = useState("");
  const [bankAccount, setBankAccount] = useState("");
  const [bankHolder, setBankHolder] = useState("");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const ok = await onCreate({
      code: code.trim(),
      name: name.trim(),
      contact_email: email.trim() || undefined,
      phone_number: phone.trim() || undefined,
      tax_id_npwp: npwp.trim() || undefined,
      payment_terms_days: Number(terms) || 30,
      bank_code: bankCode.trim() || undefined,
      bank_account_number: bankAccount.trim() || undefined,
      bank_account_holder: bankHolder.trim() || undefined,
    });
    if (ok) {
      setCode("");
      setName("");
      setEmail("");
      setPhone("");
      setNpwp("");
      setBankCode("");
      setBankAccount("");
      setBankHolder("");
    }
  }

  return (
    <form onSubmit={handleSubmit} className="rounded-2xl border border-line bg-surface p-4">
      <h2 className="text-sm font-semibold text-ink">Register New Supplier</h2>
      <p className="mt-0.5 text-xs text-muted">
        Subsequent bank account modifications on existing suppliers are automatically routed to Approval Inbox (SoD anti-fraud).
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <input
          required
          placeholder="Supplier code (e.g. SUP-001)"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        />
        <input
          required
          placeholder="Legal / trading name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        />
        <input
          type="email"
          placeholder="Contact email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        />
        <input
          placeholder="Phone number"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        />
        <input
          placeholder="NPWP (optional)"
          value={npwp}
          onChange={(e) => setNpwp(e.target.value)}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        />
        <input
          type="number"
          min="0"
          max="365"
          placeholder="Payment terms (days)"
          value={terms}
          onChange={(e) => setTerms(e.target.value)}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        />
        <input
          placeholder="Bank code (e.g. BCA)"
          value={bankCode}
          onChange={(e) => setBankCode(e.target.value)}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        />
        <input
          placeholder="Bank account number"
          value={bankAccount}
          onChange={(e) => setBankAccount(e.target.value)}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        />
        <input
          placeholder="Account holder name"
          value={bankHolder}
          onChange={(e) => setBankHolder(e.target.value)}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        />
      </div>
      <div className="mt-3 flex justify-end">
        <button
          type="submit"
          disabled={submitting}
          className="rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-ink transition hover:opacity-90 disabled:opacity-50"
        >
          {submitting ? "Saving..." : "Add Supplier"}
        </button>
      </div>
    </form>
  );
}
