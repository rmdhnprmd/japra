"use client";

import type { TaxAmendmentRecordDto } from "@japra/api-contract";
import { useState, type FormEvent } from "react";
import { TaxAmendmentCard } from "@/components/erp/finance/periods-claims/TaxAmendmentCard";
import {
  ErpButton,
  ErpFormField,
  ErpFormSectionCard,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";

interface TaxAmendmentsPanelProps {
  records: TaxAmendmentRecordDto[];
  submitting: boolean;
  onCreate: (payload: {
    original_period_ym: string;
    tax_type: "PPN" | "PB1" | "PPH21" | "PPH23";
    dpp_amount: number;
    tax_amount: number;
    notes?: string;
  }) => Promise<void>;
  onFile: (recordId: string, bpeNumber: string) => Promise<void>;
}

export function TaxAmendmentsPanel({
  records,
  submitting,
  onCreate,
  onFile,
}: TaxAmendmentsPanelProps) {
  const [origPeriod, setOrigPeriod] = useState(() => new Date().toISOString().slice(0, 7));
  const [taxType, setTaxType] = useState<"PPN" | "PB1" | "PPH21" | "PPH23">("PPN");
  const [dppAmount, setDppAmount] = useState("1000000");
  const [taxAmount, setTaxAmount] = useState("110000");
  const [notes, setNotes] = useState("");

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    await onCreate({
      original_period_ym: origPeriod,
      tax_type: taxType,
      dpp_amount: Number(dppAmount) || 0,
      tax_amount: Number(taxAmount) || 0,
      notes: notes.trim() || undefined,
    });
    setNotes("");
  }

  return (
    <div className="space-y-4">
      <form onSubmit={handleCreate}>
        <ErpFormSectionCard
          title="Draft SPT Pembetulan (Retroactive Tax Amendment)"
          headerBorder={false}
        >
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <ErpFormField htmlFor="tax-amend-period" label="Original Period" required>
              <ErpInput
                id="tax-amend-period"
                required
                mono
                pattern="\d{4}-\d{2}"
                value={origPeriod}
                onChange={(e) => setOrigPeriod(e.target.value)}
                placeholder="Original YYYY-MM"
              />
            </ErpFormField>

            <ErpFormField htmlFor="tax-amend-type" label="Tax Type">
              <ErpSelect
                id="tax-amend-type"
                value={taxType}
                onChange={(e) =>
                  setTaxType(e.target.value as "PPN" | "PB1" | "PPH21" | "PPH23")
                }
              >
                <option value="PPN">PPN</option>
                <option value="PB1">PB1 (Resto)</option>
                <option value="PPH21">PPh 21</option>
                <option value="PPH23">PPh 23</option>
              </ErpSelect>
            </ErpFormField>

            <ErpFormField htmlFor="tax-amend-dpp" label="DPP (IDR)" required>
              <ErpInput
                id="tax-amend-dpp"
                type="number"
                min="0"
                required
                mono
                value={dppAmount}
                onChange={(e) => setDppAmount(e.target.value)}
                placeholder="DPP"
              />
            </ErpFormField>

            <ErpFormField htmlFor="tax-amend-amount" label="Tax Amount (IDR)" required>
              <ErpInput
                id="tax-amend-amount"
                type="number"
                min="0"
                required
                mono
                value={taxAmount}
                onChange={(e) => setTaxAmount(e.target.value)}
                placeholder="Tax Amount"
              />
            </ErpFormField>

            <ErpFormField htmlFor="tax-amend-notes" label="Notes">
              <ErpInput
                id="tax-amend-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Amendment notes"
              />
            </ErpFormField>
          </div>
          <ErpButton type="submit" disabled={submitting} className="mt-4">
            Create SPT Pembetulan Draft
          </ErpButton>
        </ErpFormSectionCard>
      </form>

      {records.length === 0 ? (
        <ErpStatusBox message="No SPT Pembetulan tax amendments drafted in scope." />
      ) : (
        <div className="space-y-3">
          {records.map((record) => (
            <TaxAmendmentCard
              key={record.id}
              record={record}
              submitting={submitting}
              onFile={onFile}
            />
          ))}
        </div>
      )}
    </div>
  );
}
