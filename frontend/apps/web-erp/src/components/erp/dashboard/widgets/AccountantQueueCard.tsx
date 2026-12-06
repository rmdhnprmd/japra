"use client";

import type { DashboardAccountantQueueDto } from "@japra/api-contract";
import { formatCompactIdr } from "@/lib/workspace/formatters";
import { ErpBentoCard } from "./ErpBentoCard";
import { ErpTonePill } from "./ErpPills";
import { ErpMetricStrip, ErpQueueEmpty, ErpQueueRow } from "./ErpQueuePrimitives";

export function AccountantQueueCard({
  queue,
}: {
  queue: DashboardAccountantQueueDto;
}) {
  const totalActionable =
    queue.bills_to_verify_count +
    queue.actionable_payroll_count +
    queue.open_shortage_claims_count;

  return (
    <ErpBentoCard
      title="Verification & Disbursement"
      subtitle="Supplier bills, regular payroll & claims"
      icon="finance"
      iconToneClass="bg-tint-peach text-[var(--tint-ink-peach)]"
      badge={
        <ErpTonePill
          tone={totalActionable > 0 ? "peach" : "mint"}
          className="px-2 tabular-nums"
        >
          {totalActionable > 0 ? `${totalActionable} queued` : "All clear"}
        </ErpTonePill>
      }
      headerHref="/finance/ap"
      justifyBetween
    >
      <div className="mt-4 flex flex-1 flex-col justify-between gap-3.5">
        <ErpMetricStrip
          bordered={false}
          items={[
            {
              id: "bills",
              label: "Bills to Verify",
              value: queue.bills_to_verify_count,
              sublabel: formatCompactIdr(queue.bills_to_verify_amount),
            },
            {
              id: "payroll",
              label: "Payroll Batches",
              value: queue.actionable_payroll_count,
              sublabel: "Regular staff",
            },
            {
              id: "claims",
              label: "Shortage Claims",
              value: queue.open_shortage_claims_count,
              sublabel: formatCompactIdr(queue.open_shortage_claims_amount),
            },
          ]}
        />

        <div className="space-y-2">
          {queue.items.length === 0 ? (
            <ErpQueueEmpty message="No bills or payroll batches awaiting verification." />
          ) : (
            queue.items.map((item) => (
              <ErpQueueRow
                key={item.id}
                dotColorVar={
                  item.type === "PAYROLL" ? "var(--accent)" : "var(--erp-tangerine)"
                }
                primary={item.reference}
                secondary={item.subtitle}
                value={formatCompactIdr(item.amount)}
                statusLabel={
                  item.type === "PAYROLL"
                    ? item.status.replaceAll("_", " ").toLowerCase()
                    : "Verify"
                }
                statusTone={item.type === "PAYROLL" ? "lavender" : "peach"}
                href={item.href}
              />
            ))
          )}
        </div>
      </div>
    </ErpBentoCard>
  );
}
