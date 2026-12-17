"use client";

import type { CustomerDetailDto } from "@japra/api-contract";
import { Wallet } from "lucide-react";
import { useState } from "react";
import { ErpSplitFormSection } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { InlineButtonTabBar } from "@/components/erp/shared/navigation/ErpInlineTabBar";
import { cn } from "@/lib/utils";
import { formatIdr } from "@/lib/workspace/formatters";
import { downloadCustomerRefundPaymentProof } from "@/lib/workspace/workspaceClient";
import {
  CustomerCreditApplicationsTable,
  CustomerCreditRefundsTable,
  CustomerCreditSourcesTable,
} from "./CustomerCreditTables";

type CreditLedgerTab = "sources" | "applications" | "refunds";

export function CustomerCreditSection({
  customer,
  canManageCredit,
  submitting,
  onCancelRefund,
  onDownloadError,
}: {
  customer: CustomerDetailDto;
  canManageCredit: boolean;
  submitting: boolean;
  onCancelRefund: (refundId: string) => Promise<void>;
  onDownloadError?: (message: string) => void;
}) {
  const [activeTab, setActiveTab] = useState<CreditLedgerTab>("sources");
  const [downloadingRefundId, setDownloadingRefundId] = useState<string | null>(null);
  const ledger = customer.credit_ledger;

  if (!ledger) return null;

  async function handleDownloadProof(refundId: string, refundNumber: string) {
    setDownloadingRefundId(refundId);
    try {
      const res = await downloadCustomerRefundPaymentProof(
        customer.id,
        refundId,
        refundNumber,
      );
      if (!res.ok) {
        onDownloadError?.(res.error ?? "Failed to download refund payment proof.");
      }
    } finally {
      setDownloadingRefundId(null);
    }
  }

  const hasAnyCreditActivity =
    ledger.gross_credit_balance > 0 ||
    ledger.reserved_refund_balance > 0 ||
    ledger.sources.length > 0 ||
    ledger.applications.length > 0 ||
    ledger.refunds.length > 0;

  if (!hasAnyCreditActivity) return null;

  return (
    <ErpSplitFormSection
      title="Customer Overpayment Credit (2115)"
      description="Unallocated customer transfers and post-paid credit note surpluses available to offset invoices or refund."
      actions={
        <InlineButtonTabBar<CreditLedgerTab>
          ariaLabel="Customer credit ledger"
          activeKey={activeTab}
          onChange={setActiveTab}
          size="sm"
          tone="surface"
          items={[
            { key: "sources", label: "Credit Sources", count: ledger.sources.length },
            { key: "applications", label: "Applied", count: ledger.applications.length },
            { key: "refunds", label: "Refunds", count: ledger.refunds.length },
          ]}
        />
      }
    >
      <div className="mb-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <div className="rounded-xl border border-line bg-surface-2/40 px-3.5 py-2.5">
          <p className="flex items-center gap-1.5 text-[11px] font-medium text-muted">
            <Wallet className="size-3.5 text-accent" aria-hidden />
            <span>Gross Liability (2115)</span>
          </p>
          <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-ink">
            {formatIdr(ledger.gross_credit_balance)}
          </p>
        </div>
        <div className="rounded-xl border border-line bg-surface-2/40 px-3.5 py-2.5">
          <p className="text-[11px] font-medium text-muted">Reserved (Pending Refund)</p>
          <p
            className={cn(
              "mt-1 font-mono text-sm font-semibold tabular-nums",
              ledger.reserved_refund_balance > 0 ? "text-warning" : "text-muted",
            )}
          >
            {formatIdr(ledger.reserved_refund_balance)}
          </p>
        </div>
        <div className="rounded-xl border border-line bg-surface-2/40 px-3.5 py-2.5">
          <p className="text-[11px] font-medium text-muted">Available to Apply / Refund</p>
          <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-[var(--tint-ink-mint)]">
            {formatIdr(ledger.available_credit_balance)}
          </p>
        </div>
      </div>

      {activeTab === "sources" ? (
        <CustomerCreditSourcesTable sources={ledger.sources} />
      ) : null}

      {activeTab === "applications" ? (
        <CustomerCreditApplicationsTable applications={ledger.applications} />
      ) : null}

      {activeTab === "refunds" ? (
        <CustomerCreditRefundsTable
          refunds={ledger.refunds}
          canManageCredit={canManageCredit}
          submitting={submitting}
          downloadingRefundId={downloadingRefundId}
          onDownloadProof={(refundId, refundNumber) =>
            void handleDownloadProof(refundId, refundNumber)
          }
          onCancelRefund={onCancelRefund}
        />
      ) : null}
    </ErpSplitFormSection>
  );
}
