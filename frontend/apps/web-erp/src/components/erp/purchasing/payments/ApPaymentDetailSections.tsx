"use client";

import type { ApPaymentDetailDto } from "@japra/api-contract";
import { formatIdr } from "@japra/shared";
import Link from "next/link";
import { ErpSplitFormSection } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpDetailSpecList } from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpEmptyState } from "@/components/erp/shared/ui/ErpEmptyState";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { formatDateId, formatDateTimeId, formatEnumLabel } from "@/lib/workspace/formatters";
import { resolveApPaymentTypeBadge } from "./apPaymentUtils";

export function ApPaymentDetailSections({
  payment,
}: {
  payment: ApPaymentDetailDto;
}) {
  const typeBadge = resolveApPaymentTypeBadge(payment.payment_type);

  return (
    <>
      <ErpSplitFormSection
        title="Disbursement Overview"
        description="Cash/Bank source, vendor metadata, and linked Purchase Order reference."
      >
        <div className="grid gap-6 sm:grid-cols-2">
          <ErpDetailSpecList
            rows={[
              {
                label: "Supplier",
                value: (
                  <Link
                    href={`/purchasing/suppliers/${payment.supplier_id}`}
                    className="font-semibold text-accent hover:underline"
                  >
                    {payment.supplier_name ?? "Supplier"}
                  </Link>
                ),
              },
              { label: "Branch", value: payment.branch_name ?? "—" },
              {
                label: "Payment Type",
                value: (
                  <ErpStatusBadge tone={typeBadge.tone} shape="rounded">
                    {typeBadge.label}
                  </ErpStatusBadge>
                ),
              },
              { label: "Payment Date", value: formatDateId(payment.payment_date), mono: true },
            ]}
          />
          <ErpDetailSpecList
            rows={[
              { label: "Cash / Bank Account", value: payment.cash_bank_account_name ?? "—" },
              { label: "Transfer Reference", value: payment.transfer_reference ?? "—", mono: true },
              {
                label: "Linked PO",
                value: payment.purchase_order_id ? (
                  <Link
                    href={`/purchasing/orders/${payment.purchase_order_id}`}
                    className="text-accent hover:underline"
                  >
                    {payment.po_number ?? payment.purchase_order_id}
                  </Link>
                ) : (
                  "—"
                ),
                mono: Boolean(payment.purchase_order_id),
                tone: payment.purchase_order_id ? "default" : "muted",
              },
              { label: "Notes", value: payment.notes?.trim() || "—", tone: payment.notes ? "default" : "muted" },
              {
                label: "Currency & FX",
                value: `${payment.currency_code ?? "IDR"} (Rate ${(payment.exchange_rate ?? 1).toLocaleString("id-ID")})${
                  payment.realized_fx_gain_loss
                    ? ` · FX ${formatIdr(payment.realized_fx_gain_loss)}`
                    : ""
                }`,
                mono: true,
              },
            ]}
          />
        </div>
      </ErpSplitFormSection>

      <ErpSplitFormSection
        title={`Bill Allocations (${payment.allocations.length})`}
        description="Supplier bills directly settled by this AP disbursement."
      >
        {payment.allocations.length === 0 ? (
          <ErpEmptyState
            title="No direct bill allocations"
            description="Funds entered Supplier Credit Receivable (1125) and can be applied onto open AP bills."
            className="py-6"
          />
        ) : (
          <ErpTableShell
            pagination={null}
            className="rounded-xl border-line/80"
            head={
              <tr>
                <th className="px-3 py-2.5">Bill No.</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5">Due Date</th>
                <th className="px-3 py-2.5 text-right">Bill Total</th>
                <th className="px-3 py-2.5 text-right">Allocated</th>
              </tr>
            }
          >
            {payment.allocations.map((alloc) => (
              <tr key={alloc.id} className="hover:bg-surface-2/30">
                <td className="px-3 py-2.5">
                  <Link
                    href={`/purchasing/bills/${alloc.supplier_bill_id}`}
                    className="font-mono font-semibold text-accent hover:underline"
                  >
                    {alloc.bill_number}
                  </Link>
                </td>
                <td className="px-3 py-2.5 text-xs text-muted">
                  {alloc.bill_status ? formatEnumLabel(alloc.bill_status) : "—"}
                </td>
                <td className="px-3 py-2.5 font-mono text-xs text-muted tabular-nums">
                  {formatDateId(alloc.due_date)}
                </td>
                <td className="px-3 py-2.5 text-right font-mono text-ink tabular-nums">
                  {alloc.bill_total !== null ? formatIdr(alloc.bill_total) : "—"}
                </td>
                <td className="px-3 py-2.5 text-right font-mono font-semibold text-[var(--tint-ink-mint)] tabular-nums">
                  {formatIdr(alloc.allocated_amount)}
                </td>
              </tr>
            ))}
          </ErpTableShell>
        )}
      </ErpSplitFormSection>

      {payment.credit_applications.length > 0 ? (
        <ErpSplitFormSection
          title={`Subsequent Credit Applications (${payment.credit_applications.length})`}
          description="Supplier Credit (1125) slices from this deposit/overpayment later applied onto open AP bills."
        >
          <ErpTableShell
            pagination={null}
            className="rounded-xl border-line/80"
            head={
              <tr>
                <th className="px-3 py-2.5">App No.</th>
                <th className="px-3 py-2.5">Supplier Bill</th>
                <th className="px-3 py-2.5">Applied Date</th>
                <th className="px-3 py-2.5">Applied By</th>
                <th className="px-3 py-2.5 text-right">Applied Amount</th>
              </tr>
            }
          >
            {payment.credit_applications.map((app) => (
              <tr key={app.id} className="hover:bg-surface-2/30">
                <td className="px-3 py-2.5 font-mono text-xs text-ink">
                  {app.application_number}
                </td>
                <td className="px-3 py-2.5">
                  <Link
                    href={`/purchasing/bills/${app.supplier_bill_id}`}
                    className="font-mono font-semibold text-accent hover:underline"
                  >
                    {app.bill_number}
                  </Link>
                </td>
                <td className="px-3 py-2.5 font-mono text-xs text-muted tabular-nums">
                  {app.application_date ? formatDateId(app.application_date) : app.applied_at ? formatDateTimeId(app.applied_at) : "—"}
                </td>
                <td className="px-3 py-2.5 text-xs text-muted">
                  {app.applied_by_name ?? "Staff"}
                </td>
                <td className="px-3 py-2.5 text-right font-mono font-semibold text-[var(--tint-ink-mint)] tabular-nums">
                  {formatIdr(app.applied_amount)}
                </td>
              </tr>
            ))}
          </ErpTableShell>
        </ErpSplitFormSection>
      ) : null}
    </>
  );
}
