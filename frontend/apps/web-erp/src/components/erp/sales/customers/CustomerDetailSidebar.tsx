"use client";

import type { CustomerDetailDto } from "@japra/api-contract";
import { Plus, ShieldAlert } from "lucide-react";
import {
  ErpDetailRail,
  ErpDetailRailSection,
  ErpDetailSpecList,
  ErpDetailStatStrip,
} from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpLinkButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpGovernanceNote } from "@/components/erp/shared/ui/ErpGovernanceNote";
import { ErpProgressBar } from "@/components/erp/shared/ui/ErpProgressBar";
import { cn } from "@/lib/utils";
import { formatIdr } from "@/lib/workspace/formatters";

/**
 * Customer-specific sticky dossier rail summarizing credit exposure,
 * sales totals, and quick document creation actions.
 */
export function CustomerDetailSidebar({
  customer,
  canMutate,
}: {
  customer: CustomerDetailDto;
  canMutate: boolean;
}) {
  const utilizationPct =
    customer.credit_limit > 0
      ? Math.min(
          100,
          Math.round((customer.open_ar_balance / customer.credit_limit) * 100),
        )
      : customer.open_ar_balance > 0
        ? 100
        : 0;

  return (
    <ErpDetailRail
      footer={
        canMutate ? (
          <div className="space-y-2">
            <ErpLinkButton
              href="/sales/orders/create"
              variant="secondary"
              size="md"
              rounded="xl"
              fullWidth
              className="gap-1.5 bg-surface"
            >
              <Plus className="size-3.5" aria-hidden />
              <span>Create Sales Order</span>
            </ErpLinkButton>
            <ErpLinkButton
              href="/sales/quotations/create"
              variant="ghost"
              size="sm"
              rounded="xl"
              fullWidth
              className="gap-1.5"
            >
              <Plus className="size-3.5" aria-hidden />
              <span>Create Quotation</span>
            </ErpLinkButton>
          </div>
        ) : undefined
      }
    >
      <ErpDetailRailSection>
        <p className="text-[11.5px] font-medium text-muted">Available Credit</p>
        <p
          className={cn(
            "mt-1.5 font-mono text-2xl font-semibold tracking-tight tabular-nums",
            customer.available_credit < 0
              ? "text-danger"
              : "text-[var(--tint-ink-mint)]",
          )}
        >
          {formatIdr(customer.available_credit)}
        </p>

        <div className="mt-4 space-y-1.5">
          <div className="flex items-center justify-between text-[11px] text-muted">
            <span>Credit Utilization</span>
            <span className="font-mono tabular-nums">{utilizationPct}%</span>
          </div>
          <ErpProgressBar
            value={utilizationPct}
            height="xs"
            trackTone="line"
            tone={
              utilizationPct >= 90
                ? "danger"
                : utilizationPct >= 70
                  ? "warning"
                  : "accent"
            }
          />
        </div>

        <ErpDetailSpecList
          className="mt-5"
          rows={[
            {
              label: "Credit Limit",
              value: formatIdr(customer.credit_limit),
              mono: true,
            },
            {
              label: "Open AR Exposure",
              value: formatIdr(customer.open_ar_balance),
              mono: true,
            },
          ]}
        />

        {customer.credit_limit_change_status === "PENDING_APPROVAL" ? (
          <ErpGovernanceNote
            icon={ShieldAlert}
            tone="warning"
            title="Limit Pending Approval"
            className="mt-5 border-t border-line/80 pt-4"
          >
            Proposed limit:{" "}
            <span className="font-mono font-semibold tabular-nums text-ink">
              {formatIdr(customer.pending_credit_limit ?? 0)}
            </span>
          </ErpGovernanceNote>
        ) : null}
      </ErpDetailRailSection>

      <ErpDetailRailSection title="Sales Summary">
        <ErpDetailSpecList
          rows={[
            {
              label: "Total Invoiced",
              value: formatIdr(customer.summary.total_invoiced_amount),
              mono: true,
            },
            {
              label: "Total Paid",
              value: formatIdr(customer.summary.total_paid_amount),
              mono: true,
              tone: "positive",
            },
          ]}
        />

        <ErpDetailStatStrip
          className="mt-5"
          items={[
            { label: "Orders", value: customer.summary.orders_count },
            { label: "Open Inv", value: customer.summary.open_invoices_count },
            { label: "Quotes", value: customer.summary.quotations_count },
          ]}
        />
      </ErpDetailRailSection>
    </ErpDetailRail>
  );
}
