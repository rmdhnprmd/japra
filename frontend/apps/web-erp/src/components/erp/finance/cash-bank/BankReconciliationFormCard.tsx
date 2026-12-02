"use client";

import type { CashBankAccountDto } from "@japra/api-contract";
import { useState, type FormEvent } from "react";
import {
  ErpButton,
  ErpFormField,
  ErpFormSectionCard,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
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
  const [lineDesc, setLineDesc] = useState("Bank Admin Fee");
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
    <form onSubmit={handleSubmit}>
      <ErpFormSectionCard title="Start Bank Reconciliation" headerBorder={false}>
        <div className="grid gap-3 sm:grid-cols-2">
        <ErpFormField htmlFor="bank-rec-account" label="Bank / Cash Account" required>
          <ErpSelect
            id="bank-rec-account"
            required
            value={recAccountId}
            onChange={(e) => setRecAccountId(e.target.value)}
          >
            <option value="">Select Bank/Cash Account...</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} (Book: {formatIdr(a.balance)})
              </option>
            ))}
          </ErpSelect>
        </ErpFormField>

        <ErpFormField htmlFor="bank-rec-date" label="Statement Date" required>
          <ErpInput
            id="bank-rec-date"
            type="date"
            required
            value={statementDate}
            onChange={(e) => setStatementDate(e.target.value)}
          />
        </ErpFormField>

        <ErpFormField htmlFor="bank-rec-ending" label="Statement Ending Balance" required>
          <ErpInput
            id="bank-rec-ending"
            type="number"
            required
            mono
            value={endingBalance}
            onChange={(e) => setEndingBalance(e.target.value)}
            placeholder="Statement Ending Balance"
          />
        </ErpFormField>

        <ErpFormField htmlFor="bank-rec-desc" label="Statement Line Description" required>
          <ErpInput
            id="bank-rec-desc"
            required
            value={lineDesc}
            onChange={(e) => setLineDesc(e.target.value)}
            placeholder="Statement line description"
          />
        </ErpFormField>

        <ErpFormField htmlFor="bank-rec-amount" label="Line Amount" required>
          <ErpInput
            id="bank-rec-amount"
            type="number"
            min="1"
            required
            mono
            value={lineAmount}
            onChange={(e) => setLineAmount(e.target.value)}
            placeholder="Line amount"
          />
        </ErpFormField>

        <ErpFormField htmlFor="bank-rec-dir" label="Direction">
          <ErpSelect
            id="bank-rec-dir"
            value={lineDir}
            onChange={(e) => setLineDir(e.target.value as "DEBIT" | "CREDIT")}
          >
            <option value="DEBIT">DEBIT (Outflow / Fee)</option>
            <option value="CREDIT">CREDIT (Inflow / Interest)</option>
          </ErpSelect>
        </ErpFormField>
      </div>
      <ErpButton type="submit" variant="cta" disabled={submitting} className="mt-4">
        Create Statement Draft
      </ErpButton>
      </ErpFormSectionCard>
    </form>
  );
}
