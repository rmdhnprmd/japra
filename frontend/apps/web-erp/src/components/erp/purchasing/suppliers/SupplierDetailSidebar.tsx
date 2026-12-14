"use client";

import type { SupplierDetailDto } from "@japra/api-contract";
import { Plus, ShieldAlert } from "lucide-react";
import {
  ErpDetailRail,
  ErpDetailRailSection,
  ErpDetailSpecList,
  ErpDetailStatStrip,
} from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpLinkButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpGovernanceNote } from "@/components/erp/shared/ui/ErpGovernanceNote";
import { cn } from "@/lib/utils";
import { formatIdr } from "@/lib/workspace/formatters";

/**
 * Supplier-specific sticky dossier rail summarizing AP exposure, bank governance,
 * purchasing totals, and quick document creation actions.
 */
export function SupplierDetailSidebar({
  supplier,
  canMutate,
  canApplyCredit = false,
}: {
  supplier: SupplierDetailDto;
  canMutate: boolean;
  canApplyCredit?: boolean;
}) {
  const pendingBank = supplier.pending_bank_payload;
  const availableCredit = supplier.summary.available_credit_balance ?? 0;
  const bankSummary = supplier.bank_account_number
    ? `${supplier.bank_code ?? "BANK"} · ${supplier.bank_account_number}`
    : "Not configured";

  return (
    <ErpDetailRail
      footer={
        canMutate || canApplyCredit ? (
          <div className="space-y-2">
            {canMutate ? (
              <>
                <ErpLinkButton
                  href={`/purchasing/orders/create?supplier_id=${supplier.id}`}
                  variant="secondary"
                  size="md"
                  rounded="xl"
                  fullWidth
                  className="gap-1.5 bg-surface"
                >
                  <Plus className="size-3.5" aria-hidden />
                  <span>Create Purchase Order</span>
                </ErpLinkButton>
                <ErpLinkButton
                  href={`/purchasing/bills/create?supplier_id=${supplier.id}`}
                  variant="ghost"
                  size="sm"
                  rounded="xl"
                  fullWidth
                  className="gap-1.5"
                >
                  <Plus className="size-3.5" aria-hidden />
                  <span>Create Supplier Bill</span>
                </ErpLinkButton>
              </>
            ) : null}
            {canApplyCredit ? (
              <ErpLinkButton
                href={`/purchasing/payments/create?supplier_id=${supplier.id}`}
                variant="ghost"
                size="sm"
                rounded="xl"
                fullWidth
                className="gap-1.5"
              >
                <Plus className="size-3.5" aria-hidden />
                <span>Record Payment / Deposit</span>
              </ErpLinkButton>
            ) : null}
          </div>
        ) : undefined
      }
    >
      <ErpDetailRailSection>
        <p className="text-[11.5px] font-medium text-muted">Open AP Balance</p>
        <p
          className={cn(
            "mt-1.5 font-mono text-2xl font-semibold tracking-tight tabular-nums",
            supplier.summary.open_ap_balance > 0 ? "text-ink" : "text-[var(--tint-ink-mint)]",
          )}
        >
          {formatIdr(supplier.summary.open_ap_balance)}
        </p>

        <ErpDetailSpecList
          className="mt-5"
          rows={[
            {
              label: "Total Billed",
              value: formatIdr(supplier.summary.total_billed_amount),
              mono: true,
            },
            {
              label: "Total Paid",
              value: formatIdr(supplier.summary.total_paid_amount),
              mono: true,
              tone: "positive",
            },
            {
              label: "Available Credit (1125)",
              value: formatIdr(availableCredit),
              mono: true,
              tone: availableCredit > 0 ? "positive" : "muted",
            },
          ]}
        />

        {supplier.bank_change_status === "PENDING_APPROVAL" && pendingBank ? (
          <ErpGovernanceNote
            icon={ShieldAlert}
            tone="warning"
            title="Bank Change Pending Approval"
            className="mt-5 border-t border-line/80 pt-4"
          >
            Pending:{" "}
            <span className="font-mono font-semibold tabular-nums text-ink">
              {pendingBank.bank_code ?? "BANK"} · {pendingBank.bank_account_number ?? "—"} (
              {pendingBank.bank_account_holder ?? "—"})
            </span>
          </ErpGovernanceNote>
        ) : null}
      </ErpDetailRailSection>

      <ErpDetailRailSection title="Purchasing Summary">
        <ErpDetailSpecList
          rows={[
            {
              label: "Payment Terms",
              value:
                supplier.payment_terms_days === 0
                  ? "COD / NET 0d"
                  : `NET ${supplier.payment_terms_days}d`,
              mono: true,
            },
            {
              label: "Disbursement Bank",
              value: bankSummary,
              mono: Boolean(supplier.bank_account_number),
            },
          ]}
        />

        <ErpDetailStatStrip
          className="mt-5"
          items={[
            { label: "Orders", value: supplier.summary.orders_count },
            { label: "Open Bills", value: supplier.summary.open_bills_count },
            { label: "GRNs", value: supplier.summary.grns_count },
          ]}
        />
      </ErpDetailRailSection>
    </ErpDetailRail>
  );
}
