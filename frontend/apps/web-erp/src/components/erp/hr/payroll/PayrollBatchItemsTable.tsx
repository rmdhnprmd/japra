"use client";

import type { PayrollBatchDto } from "@japra/api-contract";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";

export function PayrollBatchItemsTable({ items }: { items: PayrollBatchDto["items"] }) {
  if (items.length === 0) return null;

  return (
    <ErpTableShell
      className="mt-4 rounded-none border-0"
      head={
        <tr className="bg-surface">
          <th className="py-2 pr-3">Employee</th>
          <th className="py-2 pr-3">Gross</th>
          <th className="py-2 pr-3">PPh 21</th>
          <th className="py-2 pr-3">BPJS Emp/Er</th>
          <th className="py-2 pr-3">Claim Ded. (Carry)</th>
          <th className="py-2">Take-Home</th>
        </tr>
      }
    >
      {items.map((item) => (
        <tr key={item.id}>
          <td className="py-2 pr-3">
            <p className="font-medium text-ink">{item.employee_name ?? item.employee_id}</p>
            <p className="font-mono text-[10.5px] text-muted">
              {item.employee_code} · {item.bank_code ?? "-"} {item.bank_account_number ?? ""}
            </p>
          </td>
          <td className="py-2 pr-3 font-mono text-ink">{formatIdr(item.gross_salary)}</td>
          <td className="py-2 pr-3 font-mono text-ink">
            {formatIdr(item.pph21_employee)} ({formatEnumLabel(item.pph21_mode)})
          </td>
          <td className="py-2 pr-3 font-mono text-muted">
            {formatIdr(item.bpjs_kes_employee + item.bpjs_jht_employee + item.bpjs_jp_employee)} /{" "}
            {formatIdr(item.bpjs_employer_total)}
          </td>
          <td className="py-2 pr-3 font-mono text-ink">
            {formatIdr(item.shortage_claim_deduction)}
            {item.shortage_claim_carry_forward > 0
              ? ` (Carry: ${formatIdr(item.shortage_claim_carry_forward)})`
              : ""}
          </td>
          <td className="py-2 font-mono font-semibold text-positive">
            {formatIdr(item.net_take_home_pay)}
          </td>
        </tr>
      ))}
    </ErpTableShell>
  );
}