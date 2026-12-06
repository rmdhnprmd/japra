"use client";

import type { DashboardHrOperationsDto } from "@japra/api-contract";
import { formatCompactIdr } from "@/lib/workspace/formatters";
import { ErpBentoCard } from "./ErpBentoCard";
import { ErpTonePill } from "./ErpPills";
import { ErpMetricStrip, ErpQueueEmpty, ErpQueueRow } from "./ErpQueuePrimitives";

export function HrOperationsCard({
  hr,
}: {
  hr: DashboardHrOperationsDto;
}) {
  return (
    <ErpBentoCard
      title="Leave & Payroll Queue"
      subtitle={`Period ${hr.period_year_month} · Regular staff`}
      icon="hr"
      iconToneClass="bg-tint-lavender text-[var(--tint-ink-lavender)]"
      badge={
        hr.pending_leave_requests.length > 0 ? (
          <ErpTonePill tone="peach" className="px-2 tabular-nums">
            {hr.pending_leave_requests.length} leave pending
          </ErpTonePill>
        ) : (
          <ErpTonePill tone="mint" className="px-2 tabular-nums">
            {hr.unverified_attendance_count} unverified
          </ErpTonePill>
        )
      }
      headerHref="/hr/leave"
      justifyBetween
    >
      <div className="mt-4 flex flex-1 flex-col justify-between gap-3.5">
        <ErpMetricStrip
          items={[
            {
              id: "leaves",
              label: "Pending Leaves",
              value: hr.pending_leave_requests.length,
            },
            {
              id: "unverified",
              label: "Unverified Logs",
              value: hr.unverified_attendance_count,
              valueClassName: hr.unverified_attendance_count > 0 ? "text-warning-ink" : undefined,
            },
            {
              id: "batches",
              label: "Payroll Batches",
              value: hr.payroll_batches.length,
              sublabel: hr.period_year_month,
            },
          ]}
        />

        <div className="space-y-2">
          {hr.pending_leave_requests.map((lr) => (
            <ErpQueueRow
              key={`lr-${lr.id}`}
              dotColorVar="var(--erp-sky)"
              primary={lr.employee_name}
              primaryMono={false}
              secondary={`${lr.leave_type} · ${lr.start_date} (${lr.total_days}d)`}
              statusLabel="Pending"
              statusTone="warning"
              href="/hr/leave"
            />
          ))}

          {hr.payroll_batches.map((pb) => (
            <ErpQueueRow
              key={`pb-${pb.id}`}
              dotColorVar="var(--accent)"
              primary={pb.batch_number}
              secondary={`Regular payroll · ${pb.period_year_month}`}
              value={formatCompactIdr(pb.total_net_amount)}
              statusLabel={pb.status.replaceAll("_", " ").toLowerCase()}
              statusTone={pb.status === "DISBURSED" ? "mint" : "lavender"}
              href="/hr/payroll"
            />
          ))}

          {hr.pending_leave_requests.length === 0 && hr.payroll_batches.length === 0 ? (
            <ErpQueueEmpty message="No pending leave requests or active regular payroll batches." />
          ) : null}
        </div>
      </div>
    </ErpBentoCard>
  );
}
