"use client";

import type { SupplierBillDto } from "@japra/api-contract";
import { formatIdr } from "@/lib/workspace/formatters";

interface SupplierBillsTableProps {
  bills: SupplierBillDto[];
  canSubmit: boolean;
  submitting: boolean;
  onSubmitBill: (billId: string) => Promise<void>;
}

export function SupplierBillsTable({
  bills,
  canSubmit,
  submitting,
  onSubmitBill,
}: SupplierBillsTableProps) {
  if (bills.length === 0) {
    return (
      <div className="rounded-2xl border border-line bg-surface p-8 text-center text-xs text-muted">
        No Supplier Bills recorded yet.
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
      <table className="w-full text-left text-xs">
        <thead className="border-b border-line bg-bg/60 font-mono text-[10.5px] uppercase text-muted">
          <tr>
            <th className="px-4 py-3">Bill &amp; Ref</th>
            <th className="px-4 py-3">Supplier</th>
            <th className="px-4 py-3">Due Date</th>
            <th className="px-4 py-3 text-right">Total</th>
            <th className="px-4 py-3">Status</th>
            <th className="px-4 py-3 text-right">Action</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {bills.map((bill) => (
            <tr key={bill.id} className="hover:bg-surface-2/40">
              <td className="px-4 py-3">
                <p className="font-mono text-[11px] font-semibold text-accent">{bill.bill_number}</p>
                <p className="font-mono text-[10.5px] text-muted">
                  {bill.vendor_invoice_no ? `Inv: ${bill.vendor_invoice_no}` : "No vendor ref"}
                  {bill.po_number ? ` · PO: ${bill.po_number}` : ""}
                </p>
              </td>
              <td className="px-4 py-3 text-ink">{bill.supplier_name ?? "—"}</td>
              <td className="px-4 py-3 font-mono text-muted">{bill.due_date ?? "—"}</td>
              <td className="px-4 py-3 text-right font-mono font-semibold text-ink">
                {formatIdr(bill.total_amount)}
              </td>
              <td className="px-4 py-3">
                <span className="rounded-full border border-line bg-bg px-2.5 py-0.5 font-mono text-[10px] font-semibold text-ink">
                  {bill.status}
                </span>
              </td>
              <td className="px-4 py-3 text-right">
                {canSubmit && bill.status === "DRAFT" ? (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => onSubmitBill(bill.id)}
                    className="rounded-lg bg-accent px-3 py-1 text-xs font-semibold text-accent-ink disabled:opacity-50"
                  >
                    Submit for 3-Way Match
                  </button>
                ) : (
                  <span className="text-[11px] text-muted">—</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
