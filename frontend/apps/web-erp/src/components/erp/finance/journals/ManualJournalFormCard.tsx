"use client";

import type { CoaAccountDto } from "@japra/api-contract";
import { useState, type FormEvent } from "react";
import {
  ErpButton,
  ErpFormField,
  ErpFormSectionCard,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";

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

  const isSameAccount = Boolean(debitCoaCode && creditCoaCode && debitCoaCode === creditCoaCode);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const val = Number(amount) || 0;
    const memo = description.trim();
    if (val <= 0 || !memo || isSameAccount) return;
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
    <form onSubmit={handleSubmit}>
      <ErpFormSectionCard title="Submit Manual Journal (Approval Gated)" headerBorder={false}>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <ErpFormField htmlFor="mj-posting-date" label="Posting Date" required>
          <ErpInput
            id="mj-posting-date"
            type="date"
            required
            value={postingDate}
            onChange={(e) => setPostingDate(e.target.value)}
          />
        </ErpFormField>

        <ErpFormField htmlFor="mj-debit-coa" label="Debit Account">
          <ErpSelect
            id="mj-debit-coa"
            value={debitCoaCode}
            onChange={(e) => setDebitCoaCode(e.target.value)}
          >
            {coas.map((c) => (
              <option key={`dr-${c.id}`} value={c.code}>
                DR: {c.code} {c.name}
              </option>
            ))}
          </ErpSelect>
        </ErpFormField>

        <ErpFormField htmlFor="mj-credit-coa" label="Credit Account">
          <ErpSelect
            id="mj-credit-coa"
            value={creditCoaCode}
            onChange={(e) => setCreditCoaCode(e.target.value)}
          >
            {coas.map((c) => (
              <option key={`cr-${c.id}`} value={c.code}>
                CR: {c.code} {c.name}
              </option>
            ))}
          </ErpSelect>
        </ErpFormField>

        <ErpFormField htmlFor="mj-amount" label="Amount (IDR)" required>
          <ErpInput
            id="mj-amount"
            type="number"
            min="1"
            required
            mono
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="Amount (IDR)"
          />
        </ErpFormField>

        <ErpFormField htmlFor="mj-description" label="Journal Memo" required>
          <ErpInput
            id="mj-description"
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Journal memo / description"
          />
        </ErpFormField>
      </div>
      {isSameAccount ? (
        <ErpCallout tone="danger" size="sm" role="alert" className="mt-3">
          Debit and Credit accounts must be different. A manual journal requires at least 2 distinct
          COA accounts.
        </ErpCallout>
      ) : null}
      <ErpButton type="submit" disabled={submitting || isSameAccount} className="mt-4">
        Submit Manual Journal for Approval
      </ErpButton>
      </ErpFormSectionCard>
    </form>
  );
}
