"use client";

import { useState, type FormEvent } from "react";

interface CustomerFormCardProps {
  submitting: boolean;
  onCreate: (payload: {
    code: string;
    name: string;
    contact_email: string | null;
    phone_number: string | null;
    tax_id_npwp: string | null;
    payment_terms_days: number;
    credit_limit: number;
  }) => Promise<boolean>;
}

export function CustomerFormCard({ submitting, onCreate }: CustomerFormCardProps) {
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [npwp, setNpwp] = useState("");
  const [termsDays, setTermsDays] = useState("30");
  const [creditLimit, setCreditLimit] = useState("25000000");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const ok = await onCreate({
      code: code.trim(),
      name: name.trim(),
      contact_email: email.trim() || null,
      phone_number: phone.trim() || null,
      tax_id_npwp: npwp.trim() || null,
      payment_terms_days: Number(termsDays) || 30,
      credit_limit: Number(creditLimit) || 0,
    });
    if (ok) {
      setCode("");
      setName("");
      setEmail("");
      setPhone("");
      setNpwp("");
    }
  }

  return (
    <form onSubmit={handleSubmit} className="rounded-2xl border border-line bg-surface p-4">
      <h2 className="text-sm font-semibold text-ink">Register B2B Customer</h2>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <input
          required
          placeholder="Code (e.g. CUST-01)"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        />
        <input
          required
          placeholder="Customer Company Name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        />
        <input
          type="email"
          placeholder="Billing Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        />
        <input
          placeholder="Phone / WhatsApp"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        />
        <input
          placeholder="Tax ID / NPWP"
          value={npwp}
          onChange={(e) => setNpwp(e.target.value)}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        />
        <input
          type="number"
          min="0"
          placeholder="Payment Terms (days)"
          value={termsDays}
          onChange={(e) => setTermsDays(e.target.value)}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        />
        <input
          type="number"
          min="0"
          step="100000"
          placeholder="Credit Limit (IDR)"
          value={creditLimit}
          onChange={(e) => setCreditLimit(e.target.value)}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        />
        <button
          type="submit"
          disabled={submitting}
          className="rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-ink disabled:opacity-50"
        >
          Add Customer
        </button>
      </div>
    </form>
  );
}
