"use client";

import type { ReactNode } from "react";
import type { SupplierBillDto } from "@japra/api-contract";
import { Pencil, Send, XCircle } from "lucide-react";
import {
  formatSupplierBillRef,
  SupplierBillMobileCard,
  SupplierBillStatusBadge,
} from "@/components/erp/purchasing/SupplierBillMobileCard";
import { ErpRowActionMenu } from "@/components/erp/shared/ErpRowActionMenu";
import { ErpStatusBox } from "@/components/erp/shared/ErpStatusBox";
import { ErpTableShell } from "@/components/erp/shared/ErpTableShell";
import { formatIdr } from "@/lib/workspace/formatters";

interface SupplierBillsTableProps {
  bills: SupplierBillDto[];
  canSubmit: boolean;
  submitting: boolean;
  isFiltered?: boolean;
  onEditBill: (bill: SupplierBillDto) => void;
  onCancelBill: (bill: SupplierBillDto) => void;
  onSubmitBill: (billId: string) => Promise<void>;
}

export function SupplierBillsTable({
  bills,
  canSubmit,
  submitting,
  isFiltered = false,
  onEditBill,
  onCancelBill,
  onSubmitBill,
}: SupplierBillsTableProps) {
  if (bills.length === 0) {
    return (
      <ErpStatusBox
        message={
          isFiltered
            ? "No Supplier Bills match the current filter."
            : "No Supplier Bills recorded yet."
        }
      />
    );
  }

  function renderBillActions(bill: SupplierBillDto, emptyFallback: ReactNode = null) {
    if (!canSubmit || bill.status !== "DRAFT") return emptyFallback;
    return (
      <ErpRowActionMenu
        ariaLabel={`Actions for bill ${bill.bill_number}`}
        title="Supplier bill actions"
        disabled={submitting}
        items={[
          {
            id: "edit",
            label: "Edit Draft",
            icon: Pencil,
            onSelect: () => onEditBill(bill),
          },
          {
            id: "submit",
            label: "Submit for 3-Way Match",
            icon: Send,
            tone: "accent",
            onSelect: () => {
              void onSubmitBill(bill.id);
            },
          },
          {
            id: "cancel",
            label: "Cancel Draft",
            icon: XCircle,
            tone: "danger",
            onSelect: () => onCancelBill(bill),
          },
        ]}
      />
    );
  }

  return (
    <div className="space-y-3">
      <div className="space-y-3 md:hidden">
        {bills.map((bill) => (
          <SupplierBillMobileCard
            key={bill.id}
            bill={bill}
            actions={renderBillActions(bill)}
          />
        ))}
      </div>

      <ErpTableShell
        className="hidden md:block"
        head={
          <tr>
            <th className="whitespace-nowrap px-4 py-3">Bill &amp; Ref</th>
            <th className="whitespace-nowrap px-4 py-3">Supplier</th>
            <th className="whitespace-nowrap px-4 py-3">Due Date</th>
            <th className="whitespace-nowrap px-4 py-3 text-right">Total</th>
            <th className="whitespace-nowrap px-4 py-3">Status</th>
            <th className="whitespace-nowrap px-4 py-3 text-right">Action</th>
          </tr>
        }
      >
        {bills.map((bill) => (
          <tr key={bill.id} className="hover:bg-surface-2/40">
            <td className="px-4 py-3">
              <p className="whitespace-nowrap font-mono text-[11px] font-semibold text-accent">
                {bill.bill_number}
              </p>
              <p className="font-mono text-[10.5px] text-muted">
                {formatSupplierBillRef(bill)}
              </p>
            </td>
            <td className="px-4 py-3 text-ink">{bill.supplier_name ?? "—"}</td>
            <td className="whitespace-nowrap px-4 py-3 font-mono text-muted">
              {bill.due_date ?? "—"}
            </td>
            <td className="whitespace-nowrap px-4 py-3 text-right font-mono font-semibold text-ink">
              {formatIdr(bill.total_amount)}
            </td>
            <td className="whitespace-nowrap px-4 py-3">
              <SupplierBillStatusBadge status={bill.status} />
            </td>
            <td className="whitespace-nowrap px-4 py-3 text-right">
              {renderBillActions(bill, <span className="text-[11px] text-muted">—</span>)}
            </td>
          </tr>
        ))}
      </ErpTableShell>
    </div>
  );
}
