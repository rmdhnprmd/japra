"use client";

import type { SupplierDetailDto } from "@japra/api-contract";
import Link from "next/link";
import type { ReactNode } from "react";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { resolveErpStatusTone } from "@/components/erp/shared/utils/erpStatusTone";
import {
  formatDateId,
  formatEnumLabel,
  formatIdr,
} from "@/lib/workspace/formatters";

const SUPPLIER_HISTORY_TONE_OVERRIDES = {
  DRAFT: "neutral",
  PENDING_VERIFICATION: "warning",
} as const;

const CELL = "px-4 py-3";
const MONO_MUTED = "whitespace-nowrap px-4 py-3 font-mono text-xs tabular-nums text-muted";
const MONO_MUTED_RIGHT = `${MONO_MUTED} text-right`;
const AMOUNT =
  "whitespace-nowrap px-4 py-3 text-right font-mono font-semibold tabular-nums text-ink";

function HistoryHead({ columns }: { columns: Array<[string, boolean?]> }) {
  return (
    <tr>
      {columns.map(([label, right]) => (
        <th key={label} className={right ? "px-4 py-2.5 text-right" : "px-4 py-2.5"}>
          {label}
        </th>
      ))}
    </tr>
  );
}

function DocLink({ href, label, sub }: { href: string; label: string; sub?: ReactNode }) {
  return (
    <td className={CELL}>
      <Link href={href} className="font-mono font-semibold text-accent hover:underline">
        {label}
      </Link>
      {sub}
    </td>
  );
}

function StatusCell({ status }: { status: string }) {
  return (
    <td className={CELL}>
      <ErpStatusBadge tone={resolveErpStatusTone(status, SUPPLIER_HISTORY_TONE_OVERRIDES)}>
        {formatEnumLabel(status)}
      </ErpStatusBadge>
    </td>
  );
}

function BranchSub({ name }: { name?: string | null }) {
  return name ? <p className="mt-0.5 text-[11px] text-muted">{name}</p> : null;
}

const TABLE_CLASS = "rounded-xl border-line/80";
const ROW_CLASS = "transition-colors hover:bg-surface-2/40";

export function SupplierHistoryOrdersTable({ supplier }: { supplier: SupplierDetailDto }) {
  return (
    <ErpTableShell
      className={TABLE_CLASS}
      isEmpty={supplier.recent_orders.length === 0}
      emptyMessage="No purchase orders recorded for this supplier yet."
      head={<HistoryHead columns={[["Order"], ["Expected Delivery"], ["Total", true], ["Status"], ["Date", true]]} />}
    >
      {supplier.recent_orders.map((order) => (
        <tr key={order.id} className={ROW_CLASS}>
          <DocLink
            href={`/purchasing/orders/${order.id}`}
            label={order.po_number}
            sub={<BranchSub name={order.branch_name} />}
          />
          <td className={MONO_MUTED}>{formatDateId(order.expected_delivery_date)}</td>
          <td className={AMOUNT}>{formatIdr(order.total_amount)}</td>
          <StatusCell status={order.status} />
          <td className={MONO_MUTED_RIGHT}>{formatDateId(order.created_at)}</td>
        </tr>
      ))}
    </ErpTableShell>
  );
}

export function SupplierHistoryBillsTable({ supplier }: { supplier: SupplierDetailDto }) {
  return (
    <ErpTableShell
      className={TABLE_CLASS}
      isEmpty={supplier.recent_bills.length === 0}
      emptyMessage="No supplier bills recorded for this supplier yet."
      head={<HistoryHead columns={[["Bill"], ["Total", true], ["Paid", true], ["Status"], ["Due Date", true]]} />}
    >
      {supplier.recent_bills.map((bill) => {
        const subParts = [bill.vendor_invoice_no, bill.po_number].filter(Boolean);
        return (
          <tr key={bill.id} className={ROW_CLASS}>
            <DocLink
              href={`/purchasing/bills/${bill.id}`}
              label={bill.bill_number}
              sub={
                subParts.length > 0 ? (
                  <p className="mt-0.5 font-mono text-[11px] text-muted">{subParts.join(" · ")}</p>
                ) : null
              }
            />
            <td className={AMOUNT}>{formatIdr(bill.total_amount)}</td>
            <td className={MONO_MUTED_RIGHT}>{formatIdr(bill.paid_amount)}</td>
            <StatusCell status={bill.status} />
            <td className={MONO_MUTED_RIGHT}>{formatDateId(bill.due_date)}</td>
          </tr>
        );
      })}
    </ErpTableShell>
  );
}

export function SupplierHistoryGrnsTable({ supplier }: { supplier: SupplierDetailDto }) {
  return (
    <ErpTableShell
      className={TABLE_CLASS}
      isEmpty={supplier.recent_grns.length === 0}
      emptyMessage="No goods received notes recorded for this supplier yet."
      head={<HistoryHead columns={[["GRN"], ["PO Reference"], ["Delivery Note"], ["Status"], ["Received", true]]} />}
    >
      {supplier.recent_grns.map((grn) => (
        <tr key={grn.id} className={ROW_CLASS}>
          <DocLink
            href={`/purchasing/grn/${grn.id}`}
            label={grn.grn_number}
            sub={<BranchSub name={grn.branch_name} />}
          />
          <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-muted">
            {grn.po_number ?? "—"}
          </td>
          <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-muted">
            {grn.vendor_delivery_no ?? "—"}
          </td>
          <StatusCell status={grn.status} />
          <td className={MONO_MUTED_RIGHT}>{formatDateId(grn.received_at)}</td>
        </tr>
      ))}
    </ErpTableShell>
  );
}
