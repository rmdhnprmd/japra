"use client";

import type { CustomerDto } from "@japra/api-contract";
import { CreditCard, Pencil } from "lucide-react";
import { useState } from "react";
import { ErpButton, ErpInput } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpRowActionMenu } from "@/components/erp/shared/ui/ErpRowActionMenu";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { formatIdr } from "@/lib/workspace/formatters";

interface CustomersTableProps {
  customers: CustomerDto[];
  canMutate: boolean;
  isFiltered?: boolean;
  submitting: boolean;
  onProposeLimit: (customerId: string, creditLimit: number) => Promise<boolean>;
  onEditCustomer: (customer: CustomerDto) => void;
}

export function CustomersTable({
  customers,
  canMutate,
  isFiltered = false,
  submitting,
  onProposeLimit,
  onEditCustomer,
}: CustomersTableProps) {
  const [editingLimitId, setEditingLimitId] = useState<string | null>(null);
  const [proposedLimit, setProposedLimit] = useState("");

  async function handleSave(customerId: string) {
    const ok = await onProposeLimit(customerId, Number(proposedLimit) || 0);
    if (ok) {
      setEditingLimitId(null);
    }
  }

  return (
    <ErpTableShell
      isEmpty={customers.length === 0}
      emptyMessage={
        isFiltered ? "No B2B customers match your search filter." : "No B2B customers found."
      }
      head={
        <tr>
          <th className="px-4 py-3">Customer</th>
          <th className="px-4 py-3">Terms / NPWP</th>
          <th className="px-4 py-3 text-right">Credit Limit</th>
          <th className="px-4 py-3 text-right">Open AR</th>
          <th className="px-4 py-3 text-right">Available</th>
          <th className="px-4 py-3 text-right">Action</th>
        </tr>
      }
    >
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
                  <p className="text-[10px] font-medium text-warning-ink">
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
              <td className="whitespace-nowrap px-4 py-3 text-right">
                {canMutate ? (
                  editingLimitId === c.id ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void handleSave(c.id);
                      }}
                      className="inline-flex items-center gap-1.5"
                    >
                      <ErpInput
                        type="number"
                        min="0"
                        step="1000"
                        required
                        aria-label={`Proposed credit limit for ${c.name}`}
                        sizeVariant="compact"
                        mono
                        noMargin
                        value={proposedLimit}
                        onChange={(e) => setProposedLimit(e.target.value)}
                        className="w-28 py-1 text-right text-xs"
                      />
                      <ErpButton
                        type="submit"
                        size="sm"
                        disabled={submitting}
                        className="px-2.5 py-1 text-[11px]"
                      >
                        Save
                      </ErpButton>
                      <ErpButton
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={submitting}
                        onClick={() => setEditingLimitId(null)}
                        className="px-2 py-1 text-[11px]"
                      >
                        Cancel
                      </ErpButton>
                    </form>
                  ) : (
                    <ErpRowActionMenu
                      ariaLabel={`Actions for customer ${c.name}`}
                      menuLabel={`Actions for ${c.name}`}
                      title="Customer actions"
                      disabled={submitting}
                      items={[
                        {
                          id: "edit",
                          label: "Edit customer",
                          icon: Pencil,
                          onSelect: () => onEditCustomer(c),
                        },
                        {
                          id: "propose-limit",
                          label: "Propose limit",
                          icon: CreditCard,
                          onSelect: () => {
                            setEditingLimitId(c.id);
                            setProposedLimit(String(c.credit_limit));
                          },
                        },
                      ]}
                    />
                  )
                ) : (
                  <span className="text-[11px] text-muted">Read-only</span>
                )}
              </td>
            </tr>
          ))}
    </ErpTableShell>
  );
}
