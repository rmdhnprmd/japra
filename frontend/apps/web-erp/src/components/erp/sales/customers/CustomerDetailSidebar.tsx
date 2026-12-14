"use client";

import type { CustomerDetailDto } from "@japra/api-contract";
import { formatIdr } from "@japra/shared";
import { ArrowUpRight, Plus, RotateCcw, ShieldAlert } from "lucide-react";
import {
  ErpDetailRail,
  ErpDetailRailSection,
  ErpDetailSpecList,
  ErpDetailStatStrip,
} from "@/components/erp/shared/documents/ErpSplitDetailShell";
import {
  ErpButton,
  ErpLinkButton,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpGovernanceNote } from "@/components/erp/shared/ui/ErpGovernanceNote";
import { ErpProgressBar } from "@/components/erp/shared/ui/ErpProgressBar";
import { cn } from "@/lib/utils";

/**
 * Customer-specific sticky dossier rail summarizing credit exposure,
 * sales totals, and quick document creation actions.
 */
export function CustomerDetailSidebar({
  customer,
  canMutate,
  canCreateInvoice = false,
  canManageCredit = false,
  onOpenApplyCredit,
  onOpenRequestRefund,
}: {
  customer: CustomerDetailDto;
  canMutate: boolean;
  canCreateInvoice?: boolean;
  canManageCredit?: boolean;
  onOpenApplyCredit?: () => void;
  onOpenRequestRefund?: () => void;
}) {
  const creditAvailable =
    customer.credit_ledger?.available_credit_balance ??
    customer.customer_credit_balance ??
    0;
  const creditReserved =
    customer.credit_ledger?.reserved_refund_balance ??
    customer.reserved_credit_balance ??
    0;
  const hasCustomerCredit = creditAvailable > 0 || creditReserved > 0;
  const hasOpenInvoices = (customer.credit_ledger?.open_invoices.length ?? 0) > 0;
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
        canMutate || canCreateInvoice ? (
          <div className="space-y-2">
            {canMutate ? (
              <>
                <ErpLinkButton
                  href={`/sales/orders/create?customer_id=${customer.id}`}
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
                  href={`/sales/quotations/create?customer_id=${customer.id}`}
                  variant="ghost"
                  size="sm"
                  rounded="xl"
                  fullWidth
                  className="gap-1.5"
                >
                  <Plus className="size-3.5" aria-hidden />
                  <span>Create Quotation</span>
                </ErpLinkButton>
              </>
            ) : null}
            {canCreateInvoice ? (
              <ErpLinkButton
                href={`/sales/invoices/create?customer_id=${customer.id}`}
                variant="secondary"
                size="sm"
                rounded="xl"
                fullWidth
                className="gap-1.5 bg-surface"
              >
                <Plus className="size-3.5" aria-hidden />
                <span>Create Sales Invoice</span>
              </ErpLinkButton>
            ) : null}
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

      {hasCustomerCredit ? (
        <ErpDetailRailSection title="Customer Credit (2115)">
          <ErpDetailSpecList
            rows={[
              {
                label: "Available Credit",
                value: formatIdr(creditAvailable),
                mono: true,
                tone: creditAvailable > 0 ? "positive" : undefined,
              },
              ...(creditReserved > 0
                ? [
                    {
                      label: "Pending Refund Hold",
                      value: formatIdr(creditReserved),
                      mono: true,
                    },
                  ]
                : []),
            ]}
          />
          {canManageCredit ? (
            <div className="mt-4 flex flex-col gap-2">
              {creditAvailable > 0 && hasOpenInvoices && onOpenApplyCredit ? (
                <ErpButton
                  type="button"
                  variant="primary"
                  size="sm"
                  rounded="xl"
                  fullWidth
                  className="gap-1.5"
                  onClick={onOpenApplyCredit}
                >
                  <ArrowUpRight className="size-3.5" aria-hidden />
                  <span>Apply Credit to Invoice</span>
                </ErpButton>
              ) : null}
              {creditAvailable > 0 && onOpenRequestRefund ? (
                <ErpButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  rounded="xl"
                  fullWidth
                  className="gap-1.5 bg-surface"
                  onClick={onOpenRequestRefund}
                >
                  <RotateCcw className="size-3.5" aria-hidden />
                  <span>Request Cash Refund</span>
                </ErpButton>
              ) : null}
              <ErpLinkButton
                href={`/sales/receipts/create?customer_id=${customer.id}`}
                variant="secondary"
                size="sm"
                rounded="xl"
                fullWidth
                className="gap-1.5 bg-surface"
              >
                <Plus className="size-3.5" aria-hidden />
                <span>Record Receipt / Deposit</span>
              </ErpLinkButton>
            </div>
          ) : null}
        </ErpDetailRailSection>
      ) : canManageCredit ? (
        <ErpDetailRailSection title="Customer Credit (2115)">
          <ErpLinkButton
            href={`/sales/receipts/create?customer_id=${customer.id}`}
            variant="secondary"
            size="sm"
            rounded="xl"
            fullWidth
            className="gap-1.5 bg-surface"
          >
            <Plus className="size-3.5" aria-hidden />
            <span>Record Receipt / Deposit</span>
          </ErpLinkButton>
        </ErpDetailRailSection>
      ) : null}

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
