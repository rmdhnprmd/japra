"use client";

import type { PayrollBatchDto } from "@japra/api-contract";
import {
  ErpMetricsGridStrip,
  type ErpMetricsGridItem,
} from "@/components/erp/shared/ui/ErpMetricsGridStrip";
import { formatIdr } from "@/lib/workspace/formatters";

export function PayrollBatchTotalsStrip({ batch }: { batch: PayrollBatchDto }) {
  const shortageDeduction = batch.total_shortage_deduction ?? 0;

  const stats: ErpMetricsGridItem[] = [
    {
      label: "Total Gross",
      value: formatIdr(batch.total_gross_amount ?? 0),
    },
    {
      label: "PPh 21",
      value: formatIdr(batch.total_pph21_amount ?? 0),
    },
    {
      label: "BPJS (Emp / Er)",
      value: `${formatIdr(batch.total_bpjs_employee ?? 0)} / ${formatIdr(batch.total_bpjs_employer ?? 0)}`,
    },
    {
      label: "Claim Deduction",
      value: formatIdr(shortageDeduction),
      tone: shortageDeduction > 0 ? "warning" : "muted",
    },
    {
      label: "Net Take-Home",
      value: formatIdr(batch.total_net_amount ?? 0),
      tone: "positive",
    },
  ];

  return (
    <ErpMetricsGridStrip
      ariaLabel="Payroll batch totals"
      variant="hairline"
      items={stats}
    />
  );
}
