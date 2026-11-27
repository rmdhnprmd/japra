"use client";

import type { ReactNode } from "react";
import type { SupplierBillDto } from "@japra/api-contract";
import { Pencil, Send, XCircle } from "lucide-react";
import { ErpRowActionMenu } from "@/components/erp/shared/ErpRowActionMenu";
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
      <div className="rounded-2xl border border-line bg-surface p-8 text-center text-xs text-muted">
        {isFiltered ? "No Supplier Bills match the current filter." : "No Supplier Bills recorded yet."}
      </div>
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
        {bills.map((bill) => {
          const isCancelled = bill.status === "CANCELLED";
          const statusBadgeClass = isCancelled
            ? "border-danger-border bg-danger-soft text-danger-ink"
            : "border-line bg-bg text-ink";

          return (
            <div key={bill.id} className="rounded-2xl border border-line bg-surface p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="whitespace-nowrap font-mono text-xs font-semibold text-accent">
                    {bill.bill_number}
                  </p>
                  <p className="mt-0.5 truncate text-xs font-medium text-ink">
                    {bill.supplier_name ?? "—"}
                  </p>
                  <p className="mt-0.5 font-mono text-[10.5px] text-muted">
                    {bill.vendor_invoice_no ? `Inv: ${bill.vendor_invoice_no}` : "No vendor ref"}
                    {bill.po_number ? ` · PO: ${bill.po_number}` : ""}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span
                    className={`whitespace-nowrap rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold ${statusBadgeClass}`}
                  >
                    {bill.status}
                  </span>
                  {renderBillActions(bill)}
                </div>
              </div>
              <div className="mt-3 flex items-center justify-between gap-2 border-t border-line/70 pt-2.5 font-mono text-xs">
                <span className="whitespace-nowrap text-[11px] text-muted">
                  Due: {bill.due_date ?? "—"}
                </span>
                <span className="whitespace-nowrap font-semibold text-ink">
                  {formatIdr(bill.total_amount)}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      <div className="hidden overflow-x-auto rounded-2xl border border-line bg-surface md:block">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-line bg-bg/60 font-mono text-[10.5px] uppercase text-muted">
            <tr>
              <th className="whitespace-nowrap px-4 py-3">Bill &amp; Ref</th>
              <th className="whitespace-nowrap px-4 py-3">Supplier</th>
              <th className="whitespace-nowrap px-4 py-3">Due Date</th>
              <th className="whitespace-nowrap px-4 py-3 text-right">Total</th>
              <th className="whitespace-nowrap px-4 py-3">Status</th>
              <th className="whitespace-nowrap px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {bills.map((bill) => {
              const isCancelled = bill.status === "CANCELLED";
              const statusBadgeClass = isCancelled
                ? "border-danger-border bg-danger-soft text-danger-ink"
                : "border-line bg-bg text-ink";

              return (
                <tr key={bill.id} className="hover:bg-surface-2/40">
                  <td className="px-4 py-3">
                    <p className="whitespace-nowrap font-mono text-[11px] font-semibold text-accent">
                      {bill.bill_number}
                    </p>
                    <p className="font-mono text-[10.5px] text-muted">
                      {bill.vendor_invoice_no ? `Inv: ${bill.vendor_invoice_no}` : "No vendor ref"}
                      {bill.po_number ? ` · PO: ${bill.po_number}` : ""}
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
                    <span
                      className={`inline-block whitespace-nowrap rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold ${statusBadgeClass}`}
                    >
                      {bill.status}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right">
                    {renderBillActions(bill, <span className="text-[11px] text-muted">—</span>)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
