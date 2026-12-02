"use client";

import { useState, type FormEvent } from "react";
import {
  ErpButton,
  ErpFormField,
  ErpFormSectionCard,
  ErpInput,
  ErpTextarea,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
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
    <form onSubmit={handleSubmit}>
      <ErpFormSectionCard title="Opening Balances (CSV or Single Line -> 3999)" headerBorder={false}>
        <div className="grid gap-3 sm:grid-cols-2">
        <ErpFormField htmlFor="ob-posting-date" label="Posting Date" required>
          <ErpInput
            id="ob-posting-date"
            type="date"
            required
            value={postingDate}
            onChange={(e) => setPostingDate(e.target.value)}
          />
        </ErpFormField>

        <ErpFormField htmlFor="ob-description" label="Description">
          <ErpInput
            id="ob-description"
            value={obDescription}
            onChange={(e) => setObDescription(e.target.value)}
            placeholder="Description"
          />
        </ErpFormField>

        <ErpFormField htmlFor="ob-coa-code" label="COA Code">
          <ErpInput
            id="ob-coa-code"
            mono
            value={obCoaCode}
            onChange={(e) => setObCoaCode(e.target.value)}
            placeholder="COA Code (e.g. 1101)"
          />
        </ErpFormField>

        <div className="grid grid-cols-2 gap-2">
          <ErpFormField htmlFor="ob-debit" label="Debit">
            <ErpInput
              id="ob-debit"
              type="number"
              min="0"
              mono
              value={obDebit}
              onChange={(e) => setObDebit(e.target.value)}
              placeholder="Debit"
            />
          </ErpFormField>
          <ErpFormField htmlFor="ob-credit" label="Credit">
            <ErpInput
              id="ob-credit"
              type="number"
              min="0"
              mono
              value={obCredit}
              onChange={(e) => setObCredit(e.target.value)}
              placeholder="Credit"
            />
          </ErpFormField>
        </div>

        <ErpFormField
          htmlFor="ob-csv-content"
          label="Bulk CSV Rows (Optional)"
          className="sm:col-span-2"
        >
          <ErpTextarea
            id="ob-csv-content"
            rows={2}
            value={csvContent}
            onChange={(e) => setCsvContent(e.target.value)}
            placeholder={"Optional CSV: code,debit,credit,memo\n1101,5000000,0,Opening Cash"}
            className="font-mono text-[11px]"
          />
        </ErpFormField>
      </div>
      <ErpButton type="submit" variant="cta" disabled={submitting} className="mt-4">
        Submit Opening Balance to TA Approval
      </ErpButton>
      </ErpFormSectionCard>
    </form>
  );
}
