"use client";

import type { PayrollBatchDto } from "@japra/api-contract";
import { ErpStatCard } from "@/components/erp/shared/ui/ErpStatCard";
import { formatIdr } from "@/lib/workspace/formatters";

export function PayrollBatchTotalsStrip({ batch }: { batch: PayrollBatchDto }) {
  const stats = [
    {
      label: "Total Gross",
      value: formatIdr(batch.total_gross_amount ?? 0),
      toneClass: "text-ink",
    },
    {
      label: "PPh 21",
      value: formatIdr(batch.total_pph21_amount ?? 0),
      toneClass: "text-ink",
    },
    {
      label: "BPJS (Emp / Er)",
      value: `${formatIdr(batch.total_bpjs_employee ?? 0)} / ${formatIdr(batch.total_bpjs_employer ?? 0)}`,
      toneClass: "text-ink",
    },
    {
      label: "Claim Deduction (PP 36/2021)",
      value: formatIdr(batch.total_shortage_deduction ?? 0),
      toneClass: "text-warning",
    },
    {
      label: "Net Take-Home",
      value: formatIdr(batch.total_net_amount ?? 0),
      toneClass: "text-positive",
    },
  ];

  return (
    <div className="mt-4 grid gap-3 sm:grid-cols-5">
      {stats.map((stat) => (
        <ErpStatCard
          key={stat.label}
          label={stat.label}
          className="rounded-xl bg-surface-2/50 p-3"
          value={
            <p className={`font-mono text-xs font-semibold ${stat.toneClass}`}>{stat.value}</p>
          }
        />
      ))}
    </div>
  );
}
