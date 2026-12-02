"use client";

import { useState, type FormEvent } from "react";
import {
  ErpButton,
  ErpFormField,
  ErpFormSectionCard,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";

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
    <form onSubmit={handleSubmit}>
      <ErpFormSectionCard title="Create Cash / Bank Account" headerBorder={false}>
        <div className="grid gap-3 sm:grid-cols-2">
        <ErpFormField htmlFor="cb-account-name" label="Account Name" required>
          <ErpInput
            id="cb-account-name"
            required
            placeholder="Account Name (e.g., BCA Branch Account)"
            value={accName}
            onChange={(e) => setAccName(e.target.value)}
          />
        </ErpFormField>

        <ErpFormField htmlFor="cb-account-type" label="Account Type">
          <ErpSelect
            id="cb-account-type"
            value={accType}
            onChange={(e) => setAccType(e.target.value as "CASH" | "BANK")}
          >
            <option value="BANK">BANK</option>
            <option value="CASH">CASH</option>
          </ErpSelect>
        </ErpFormField>

        <ErpFormField htmlFor="cb-bank-name" label="Bank Institution (optional)">
          <ErpInput
            id="cb-bank-name"
            placeholder="Bank Institution (optional)"
            value={bankName}
            onChange={(e) => setBankName(e.target.value)}
          />
        </ErpFormField>

        <ErpFormField htmlFor="cb-opening-bal" label="Opening Balance (IDR)">
          <ErpInput
            id="cb-opening-bal"
            type="number"
            min="0"
            mono
            value={openingBal}
            onChange={(e) => setOpeningBal(e.target.value)}
            placeholder="Opening Balance (IDR)"
          />
        </ErpFormField>
      </div>
      <ErpButton type="submit" disabled={submitting} className="mt-4">
        Add Account
      </ErpButton>
      </ErpFormSectionCard>
    </form>
  );
}
