"use client";

import type { PayrollBatchDto } from "@japra/api-contract";
import { cn } from "@/lib/utils";
import { formatIdr } from "@/lib/workspace/formatters";

export function PayrollBatchTotalsStrip({ batch }: { batch: PayrollBatchDto }) {
  const shortageDeduction = batch.total_shortage_deduction ?? 0;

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
      label: "Claim Deduction",
      value: formatIdr(shortageDeduction),
      toneClass: shortageDeduction > 0 ? "text-warning" : "text-muted",
    },
    {
      label: "Net Take-Home",
      value: formatIdr(batch.total_net_amount ?? 0),
      toneClass: "text-positive",
    },
  ];

  return (
    <dl className="grid grid-cols-2 gap-y-4 border-b border-line pb-4 sm:grid-cols-3 lg:grid-cols-5 lg:gap-x-0 lg:divide-x lg:divide-line">
      {stats.map((stat) => (
        <div key={stat.label} className="min-w-0 lg:px-5 lg:first:pl-0 lg:last:pr-0">
          <dt className="text-[11.5px] font-medium text-muted">{stat.label}</dt>
          <dd
            className={cn(
              "mt-1 truncate font-mono text-sm font-semibold tracking-tight tabular-nums",
              stat.toneClass,
            )}
          >
            {stat.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
