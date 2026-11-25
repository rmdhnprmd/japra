"use client";

import type { TaxAmendmentRecordDto } from "@japra/api-contract";
import { useState, type FormEvent } from "react";
import { formatIdr } from "@/lib/workspace/formatters";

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
  const [origPeriod, setOrigPeriod] = useState(() =>
    new Date().toISOString().slice(0, 7),
  );
  const [taxType, setTaxType] = useState<"PPN" | "PB1" | "PPH21" | "PPH23">(
    "PPN",
  );
  const [dppAmount, setDppAmount] = useState("1000000");
  const [taxAmount, setTaxAmount] = useState("110000");
  const [notes, setNotes] = useState("");
  const [bpeMap, setBpeMap] = useState<Record<string, string>>({});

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
      <form
        onSubmit={handleCreate}
        className="rounded-2xl border border-line bg-surface p-4"
      >
        <h3 className="text-sm font-semibold text-ink">
          Draft SPT Pembetulan (Retroactive Tax Amendment)
        </h3>
        <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          <input
            required
            pattern="\d{4}-\d{2}"
            value={origPeriod}
            onChange={(e) => setOrigPeriod(e.target.value)}
            placeholder="Original YYYY-MM"
            className="rounded-lg border border-line-strong bg-bg px-3 py-2 font-mono text-xs text-ink"
          />
          <select
            value={taxType}
            onChange={(e) =>
              setTaxType(e.target.value as "PPN" | "PB1" | "PPH21" | "PPH23")
            }
            className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
          >
            <option value="PPN">PPN</option>
            <option value="PB1">PB1 (Resto)</option>
            <option value="PPH21">PPh 21</option>
            <option value="PPH23">PPh 23</option>
          </select>
          <input
            type="number"
            min="0"
            required
            value={dppAmount}
            onChange={(e) => setDppAmount(e.target.value)}
            placeholder="DPP"
            className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
          />
          <input
            type="number"
            min="0"
            required
            value={taxAmount}
            onChange={(e) => setTaxAmount(e.target.value)}
            placeholder="Tax Amount"
            className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
          />
          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Amendment notes"
            className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
          />
        </div>
        <button
          type="submit"
          disabled={submitting}
          className="mt-3 rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-ink disabled:opacity-50"
        >
          Create SPT Pembetulan Draft
        </button>
      </form>

      <div className="space-y-2">
        {records.map((r) => (
          <div
            key={r.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-4 text-xs"
          >
            <div>
              <p className="font-mono font-semibold text-accent">
                {r.tax_type} · Period {r.original_period_ym}
              </p>
              <p className="text-muted">
                DPP {formatIdr(r.dpp_amount)} · Tax {formatIdr(r.tax_amount)}{" "}
                {r.bpe_number ? `· BPE: ${r.bpe_number}` : ""}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-line bg-bg px-2.5 py-0.5 font-mono text-[10px] font-semibold text-ink">
                {r.status}
              </span>
              <a
                href={`/api/finance/tax-amendments/${r.id}/export`}
                className="rounded-lg border border-line-strong px-2.5 py-1 text-[11px] font-medium text-ink"
              >
                Export CSV
              </a>
              {r.status !== "AMENDMENT_FILED" ? (
                <div className="flex items-center gap-1.5">
                  <input
                    value={bpeMap[r.id] ?? ""}
                    onChange={(e) =>
                      setBpeMap((p) => ({ ...p, [r.id]: e.target.value }))
                    }
                    placeholder="BPE Receipt No."
                    className="w-32 rounded border border-line-strong bg-bg px-2 py-1 font-mono text-[11px]"
                  />
                  <button
                    type="button"
                    disabled={submitting || !(bpeMap[r.id] ?? "").trim()}
                    onClick={() => onFile(r.id, (bpeMap[r.id] ?? "").trim())}
                    className="rounded bg-ink px-2.5 py-1 text-[11px] font-semibold text-bg"
                  >
                    Mark Filed
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
