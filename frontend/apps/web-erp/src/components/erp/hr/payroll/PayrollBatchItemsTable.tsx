"use client";

import type { PayrollBatchDto, PayslipDistributionDto } from "@japra/api-contract";
import { FileDown } from "lucide-react";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { resolveErpStatusTone } from "@/components/erp/shared/utils/erpStatusTone";
import { formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";

interface PayrollBatchItemsTableProps {
  batchId?: string;
  items: PayrollBatchDto["items"];
  distributions?: PayslipDistributionDto[];
  submitting?: boolean;
  onDownloadPayslip?: (batchId: string, item: PayrollBatchDto["items"][number]) => Promise<void>;
}

const DIST_STATUS_TONES = {
  SENT: "mint",
  FAILED: "danger",
  PENDING: "surface",
} as const;

export function PayrollBatchItemsTable({
  batchId,
  items,
  distributions = [],
  submitting = false,
  onDownloadPayslip,
}: PayrollBatchItemsTableProps) {
  if (items.length === 0) return null;

  return (
    <ErpTableShell
      className="rounded-[var(--erp-r-tile)] border border-line"
      minWidthClassName="min-w-[54rem]"
      head={
        <tr>
          <th className="px-4 py-2.5">Employee</th>
          <th className="px-4 py-2.5 text-right">Gross</th>
          <th className="px-4 py-2.5 text-right">PPh 21</th>
          <th className="px-4 py-2.5 text-right">BPJS (Emp / Er)</th>
          <th className="px-4 py-2.5 text-right">Shortage Cap</th>
          <th className="px-4 py-2.5 text-right">Net Take-Home</th>
          <th className="px-4 py-2.5 text-right">Payslip</th>
        </tr>
      }
    >
      {items.map((item) => {
        const bpjsEmployee =
          item.bpjs_kes_employee + item.bpjs_jht_employee + item.bpjs_jp_employee;
        const itemDistributions = distributions.filter((d) => d.payroll_batch_item_id === item.id);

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
              <span>{formatIdr(item.gross_salary)}</span>
              {(item.thr_amount ?? 0) > 0 ? (
                <span className="block text-[10.5px] text-sky-600 dark:text-sky-400">
                  THR: {formatIdr(item.thr_amount ?? 0)}
                </span>
              ) : null}
            </td>
            <td className="px-4 py-2.5 text-right font-mono tabular-nums text-ink">
              <span>{formatIdr(item.pph21_employee)}</span>
              <span className="block text-[10.5px] font-sans text-muted">
                {formatEnumLabel(item.pph21_mode)}
                {item.pph21_ter_category
                  ? ` · TER ${item.pph21_ter_category} (${item.pph21_ter_rate_percent ?? 0}%)`
                  : ""}
                {item.pph21_calculation_method === "PASAL_17_ANNUAL" ? " · Pasal 17" : ""}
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
            <td className="px-4 py-2.5 text-right">
              <div className="inline-flex flex-col items-end gap-1">
                {batchId && onDownloadPayslip ? (
                  <ErpButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={submitting}
                    onClick={() => onDownloadPayslip(batchId, item)}
                  >
                    <FileDown className="size-3.5" aria-hidden />
                    <span>Slip PDF</span>
                  </ErpButton>
                ) : null}
                {itemDistributions.length > 0 ? (
                  <div className="flex flex-wrap justify-end gap-1">
                    {itemDistributions.map((dist) => (
                      <ErpStatusBadge
                        key={dist.id}
                        tone={resolveErpStatusTone(dist.status, DIST_STATUS_TONES, "surface")}
                        shape="rounded"
                        mono={false}
                      >
                        {dist.channel === "WHATSAPP" ? "WA" : "Email"}:{" "}
                        {formatEnumLabel(dist.status)}
                      </ErpStatusBadge>
                    ))}
                  </div>
                ) : null}
              </div>
            </td>
          </tr>
        );
      })}
    </ErpTableShell>
  );
}
