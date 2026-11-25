"use client";

import type { CustomerDto } from "@japra/api-contract";
import { useState } from "react";
import { ErpStatusBox } from "@/components/erp/shared/ErpStatusBox";
import { formatIdr } from "@/lib/workspace/formatters";

interface CustomersTableProps {
  customers: CustomerDto[];
  canMutate: boolean;
  submitting: boolean;
  onProposeLimit: (customerId: string, creditLimit: number) => Promise<boolean>;
}

export function CustomersTable({
  customers,
  canMutate,
  submitting,
  onProposeLimit,
}: CustomersTableProps) {
  const [editingLimitId, setEditingLimitId] = useState<string | null>(null);
  const [proposedLimit, setProposedLimit] = useState("");

  if (customers.length === 0) {
    return <ErpStatusBox message="No B2B customers found." />;
  }

  async function handleSave(customerId: string) {
    const ok = await onProposeLimit(customerId, Number(proposedLimit) || 0);
    if (ok) {
      setEditingLimitId(null);
    }
  }

  return (
    <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
      <table className="w-full text-left text-xs">
        <thead className="border-b border-line bg-bg/60 font-mono text-[10.5px] uppercase text-muted">
          <tr>
            <th className="px-4 py-3">Customer</th>
            <th className="px-4 py-3">Terms / NPWP</th>
            <th className="px-4 py-3 text-right">Credit Limit</th>
            <th className="px-4 py-3 text-right">Open AR</th>
            <th className="px-4 py-3 text-right">Available</th>
            <th className="px-4 py-3 text-right">Action</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {customers.map((c) => (
            <tr key={c.id} className="hover:bg-surface-2/40">
              <td className="px-4 py-3">
                <p className="font-mono text-[11px] font-semibold text-accent">{c.code}</p>
                <p className="font-medium text-ink">{c.name}</p>
                <p className="text-[11px] text-muted">{c.contact_email ?? c.phone_number ?? "—"}</p>
              </td>
              <td className="px-4 py-3 font-mono text-[11px] text-muted">
                NET {c.payment_terms_days}d · {c.tax_id_npwp ?? "No NPWP"}
              </td>
              <td className="px-4 py-3 text-right font-mono font-semibold text-ink">
                {formatIdr(c.credit_limit)}
                {c.credit_limit_change_status === "PENDING_APPROVAL" ? (
                  <p className="text-[10px] text-amber-600">
                    Pending: {formatIdr(c.pending_credit_limit ?? 0)}
                  </p>
                ) : null}
              </td>
              <td className="px-4 py-3 text-right font-mono text-ink">
                {formatIdr(c.open_ar_balance)}
              </td>
              <td className="px-4 py-3 text-right font-mono text-[var(--tint-ink-mint)]">
                {formatIdr(c.available_credit)}
              </td>
              <td className="px-4 py-3 text-right">
                {canMutate ? (
                  editingLimitId === c.id ? (
                    <div className="inline-flex items-center gap-1.5">
                      <input
                        type="number"
                        value={proposedLimit}
                        onChange={(e) => setProposedLimit(e.target.value)}
                        className="w-28 rounded border border-line-strong bg-bg px-2 py-1 text-right font-mono text-xs"
                      />
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => void handleSave(c.id)}
                        className="rounded bg-accent px-2.5 py-1 text-[11px] font-semibold text-accent-ink"
                      >
                        Save
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingLimitId(c.id);
                        setProposedLimit(String(c.credit_limit));
                      }}
                      className="rounded-lg border border-line-strong px-2.5 py-1 text-[11px] font-medium text-ink hover:bg-surface-2"
                    >
                      Propose Limit
                    </button>
                  )
                ) : (
                  <span className="text-[11px] text-muted">Read-only</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
