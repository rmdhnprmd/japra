"use client";

import type { PayrollBatchDto } from "@japra/api-contract";
import { formatIdr } from "@/lib/workspace/formatters";

export function PayrollBatchTotalsStrip({ batch }: { batch: PayrollBatchDto }) {
  return (
    <div className="mt-4 grid gap-3 rounded-xl border border-line bg-surface-2/50 p-4 text-xs sm:grid-cols-5">
      <div>
        <p className="text-muted">Total Gross</p>
        <p className="font-mono font-semibold text-ink">
          {formatIdr(batch.total_gross_amount ?? 0)}
        </p>
      </div>
      <div>
        <p className="text-muted">PPh 21</p>
        <p className="font-mono font-semibold text-ink">
          {formatIdr(batch.total_pph21_amount ?? 0)}
        </p>
      </div>
      <div>
        <p className="text-muted">BPJS (Emp / Er)</p>
        <p className="font-mono font-semibold text-ink">
          {formatIdr(batch.total_bpjs_employee ?? 0)} /{" "}
          {formatIdr(batch.total_bpjs_employer ?? 0)}
        </p>
      </div>
      <div>
        <p className="text-muted">Claim Deduction (PP 36/2021)</p>
        <p className="font-mono font-semibold text-warning">
          {formatIdr(batch.total_shortage_deduction ?? 0)}
        </p>
      </div>
      <div>
        <p className="text-muted">Net Take-Home</p>
        <p className="font-mono font-semibold text-positive">
          {formatIdr(batch.total_net_amount ?? 0)}
        </p>
      </div>
    </div>
  );
}
