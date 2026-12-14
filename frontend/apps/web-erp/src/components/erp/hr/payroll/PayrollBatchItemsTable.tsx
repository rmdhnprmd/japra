"use client";

import type { PayrollBatchDto } from "@japra/api-contract";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";

export function PayrollBatchItemsTable({ items }: { items: PayrollBatchDto["items"] }) {
  if (items.length === 0) return null;

  return (
    <ErpTableShell
      className="rounded-[var(--erp-r-tile)] border border-line"
      minWidthClassName="min-w-[46rem]"
      head={
        <tr>
          <th className="px-4 py-2.5">Employee</th>
          <th className="px-4 py-2.5 text-right">Gross</th>
          <th className="px-4 py-2.5 text-right">PPh 21</th>
          <th className="px-4 py-2.5 text-right">BPJS (Emp / Er)</th>
          <th className="px-4 py-2.5 text-right">Shortage Cap</th>
          <th className="px-4 py-2.5 text-right">Net Take-Home</th>
        </tr>
      }
    >
      {items.map((item) => {
        const bpjsEmployee =
          item.bpjs_kes_employee + item.bpjs_jht_employee + item.bpjs_jp_employee;

        return (
          <tr key={item.id} className="transition-colors hover:bg-surface-2/40">
            <td className="px-4 py-2.5">
              <p className="font-medium text-ink">{item.employee_name ?? item.employee_id}</p>
              <p className="mt-0.5 font-mono text-[10.5px] text-muted">
                {item.employee_code ?? "—"} · {item.bank_code ?? "—"}{" "}
                {item.bank_account_number ?? ""}
              </p>
            </td>
            <td className="px-4 py-2.5 text-right font-mono tabular-nums text-ink">
              {formatIdr(item.gross_salary)}
            </td>
            <td className="px-4 py-2.5 text-right font-mono tabular-nums text-ink">
              <span>{formatIdr(item.pph21_employee)}</span>
              <span className="block text-[10.5px] font-sans text-muted">
                {formatEnumLabel(item.pph21_mode)}
              </span>
            </td>
            <td className="px-4 py-2.5 text-right font-mono tabular-nums text-muted">
              {formatIdr(bpjsEmployee)} / {formatIdr(item.bpjs_employer_total)}
            </td>
            <td className="px-4 py-2.5 text-right font-mono tabular-nums text-ink">
              <span className={item.shortage_claim_deduction > 0 ? "text-warning" : "text-muted"}>
                {formatIdr(item.shortage_claim_deduction)}
              </span>
              {item.shortage_claim_carry_forward > 0 ? (
                <span className="block text-[10.5px] text-muted">
                  Carry: {formatIdr(item.shortage_claim_carry_forward)}
                </span>
              ) : null}
            </td>
            <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-positive">
              {formatIdr(item.net_take_home_pay)}
            </td>
          </tr>
        );
      })}
    </ErpTableShell>
  );
}
