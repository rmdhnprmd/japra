"use client";

import type { SupplierDto } from "@japra/api-contract";
import { Pencil, Trash2 } from "lucide-react";
import { ErpRowActionMenu } from "@/components/erp/shared/ui/ErpRowActionMenu";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";

interface SuppliersTableProps {
  suppliers: SupplierDto[];
  canMutate: boolean;
  isFiltered?: boolean;
  onEdit: (supplier: SupplierDto) => void;
  onDelete: (supplier: SupplierDto) => void;
}

export function SuppliersTable({
  suppliers,
  canMutate,
  isFiltered = false,
  onEdit,
  onDelete,
}: SuppliersTableProps) {
  return (
    <ErpTableShell
      isEmpty={suppliers.length === 0}
      emptyMessage={
        isFiltered ? "No suppliers match your search filter." : "No suppliers registered yet."
      }
      head={
        <tr>
          <th className="whitespace-nowrap px-4 py-3">Supplier</th>
          <th className="whitespace-nowrap px-4 py-3">Contact &amp; Tax</th>
          <th className="whitespace-nowrap px-4 py-3">Terms</th>
          <th className="whitespace-nowrap px-4 py-3">Bank Disbursement Info</th>
          <th className="whitespace-nowrap px-4 py-3 text-right">Action</th>
        </tr>
      }
    >
          {suppliers.map((s) => (
            <tr key={s.id} className="hover:bg-surface-2/40">
              <td className="px-4 py-3">
                <p className="whitespace-nowrap font-mono text-[11px] font-semibold text-accent">{s.code}</p>
                <p className="font-medium text-ink">{s.name}</p>
              </td>
              <td className="px-4 py-3 text-muted">
                <p>{s.contact_email ?? "—"}</p>
                <p className="font-mono text-[10.5px]">
                  {s.phone_number ?? "—"} {s.tax_id_npwp ? `· NPWP ${s.tax_id_npwp}` : ""}
                </p>
              </td>
              <td className="whitespace-nowrap px-4 py-3 font-mono text-ink">Net {s.payment_terms_days}d</td>
              <td className="px-4 py-3">
                {s.bank_account_number ? (
                  <p className="font-mono text-[11px] text-ink">
                    {s.bank_code ?? "BANK"} · {s.bank_account_number} ({s.bank_account_holder ?? "—"})
                  </p>
                ) : (
                  <span className="text-muted">Not configured</span>
                )}
                {s.bank_change_status === "PENDING_APPROVAL" ? (
                  <ErpStatusBadge tone="peach" className="mt-1 px-2">
                    Bank Change Pending Approval
                  </ErpStatusBadge>
                ) : null}
              </td>
              <td className="whitespace-nowrap px-4 py-3 text-right">
                {canMutate ? (
                  <ErpRowActionMenu
                    ariaLabel={`Actions for supplier ${s.name}`}
                    menuLabel={`Actions for ${s.name}`}
                    title="Supplier actions"
                    items={[
                      {
                        id: "edit",
                        label: "Edit supplier",
                        icon: Pencil,
                        onSelect: () => onEdit(s),
                      },
                      {
                        id: "delete",
                        label: "Delete supplier",
                        icon: Trash2,
                        tone: "danger",
                        onSelect: () => onDelete(s),
                      },
                    ]}
                  />
                ) : (
                  <span className="text-[11px] text-muted">Read-only</span>
                )}
              </td>
            </tr>
          ))}
    </ErpTableShell>
  );
}
