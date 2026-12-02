"use client";

import type { SupplierBillDto } from "@japra/api-contract";
import { ArrowRight, Pencil, Send, XCircle } from "lucide-react";
import Link from "next/link";
import {
  formatSupplierBillRef,
  SupplierBillMobileCard,
  SupplierBillStatusBadge,
} from "@/components/erp/purchasing/bills/SupplierBillMobileCard";
import { ErpLinkButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  ErpRowActionMenu,
  type ErpRowActionItem,
} from "@/components/erp/shared/ui/ErpRowActionMenu";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { formatIdr } from "@/lib/workspace/formatters";

interface SupplierBillsTableProps {
  bills: SupplierBillDto[];
  canSubmit: boolean;
  submitting: boolean;
  isFiltered?: boolean;
  onEditBill: (bill: SupplierBillDto) => void;
  onCancelBill: (bill: SupplierBillDto) => void;
  onSubmitBill: (bill: SupplierBillDto) => void;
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

  function buildQuickActions(bill: SupplierBillDto): ErpRowActionItem[] {
    if (!canSubmit || bill.status !== "DRAFT") return [];
    return [
      {
        id: "edit",
        label: "Edit Draft",
        icon: Pencil,
        disabled: submitting,
        onSelect: () => onEditBill(bill),
      },
      {
        id: "submit",
        label: "Submit for 3-Way Match",
        icon: Send,
        tone: "accent",
        disabled: submitting,
        onSelect: () => onSubmitBill(bill),
      },
      {
        id: "cancel",
        label: "Cancel Draft",
        icon: XCircle,
        tone: "danger",
        disabled: submitting,
        onSelect: () => onCancelBill(bill),
      },
    ];
  }

  return (
    <div className="space-y-3">
      <div className="space-y-3 md:hidden">
        {bills.map((bill) => (
          <SupplierBillMobileCard
            key={bill.id}
            bill={bill}
            quickActions={buildQuickActions(bill)}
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
        {bills.map((bill) => {
          const detailHref = `/purchasing/bills/${bill.id}`;
          const quickActions = buildQuickActions(bill);

          return (
            <tr key={bill.id} className="hover:bg-surface-2/40">
              <td className="px-4 py-3">
                <Link
                  href={detailHref}
                  className="whitespace-nowrap font-mono text-[11px] font-semibold text-accent hover:underline"
                >
                  {bill.bill_number}
                </Link>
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
                <div className="inline-flex items-center justify-end gap-1.5">
                  {quickActions.length > 0 ? (
                    <ErpRowActionMenu
                      ariaLabel={`Actions for bill ${bill.bill_number}`}
                      title="Supplier bill actions"
                      disabled={submitting}
                      items={quickActions}
                    />
                  ) : null}
                  <ErpLinkButton
                    href={detailHref}
                    variant="secondary"
                    size="sm"
                    rounded="lg"
                    className="gap-1"
                  >
                    <span>Details</span>
                    <ArrowRight className="size-3.5" aria-hidden />
                  </ErpLinkButton>
                </div>
              </td>
            </tr>
          );
        })}
      </ErpTableShell>
    </div>
  );
}
