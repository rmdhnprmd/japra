"use client";

import type { SupplierCreditLedgerDto } from "@japra/api-contract";
import { ArrowRightLeft, Plus, Wallet } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ErpSplitFormSection } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpButton, ErpLinkButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { InlineButtonTabBar } from "@/components/erp/shared/navigation/ErpInlineTabBar";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { formatDateId, formatIdr } from "@/lib/workspace/formatters";

type CreditTab = "sources" | "applications";

interface SupplierCreditSectionProps {
  supplierId: string;
  ledger: SupplierCreditLedgerDto | null;
  canApplyCredit: boolean;
  onOpenApplyModal: () => void;
}

export function SupplierCreditSection({
  supplierId,
  ledger,
  canApplyCredit,
  onOpenApplyModal,
}: SupplierCreditSectionProps) {
  const [activeTab, setActiveTab] = useState<CreditTab>("sources");
  if (!ledger) return null;

  const hasActivity =
    ledger.available_credit_balance > 0 || ledger.sources.length > 0 || ledger.applications.length > 0;
  if (!hasActivity) return null;

  const canApplyNow = canApplyCredit && ledger.available_credit_balance > 0.0001 && ledger.open_bills.length > 0;

  return (
    <ErpSplitFormSection
      title="Supplier Overpayment & Credit Ledger (1125)"
      description="Pre-bill supplier deposits (DP PO), overpayments, and Debit Note credits available to offset open AP bills."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {canApplyCredit ? (
            <ErpLinkButton href={`/purchasing/payments/create?supplier_id=${supplierId}&mode=deposit`} variant="ghost" size="sm" className="gap-1.5">
              <Plus className="size-3.5" aria-hidden />
              <span>Record Deposit (DP)</span>
            </ErpLinkButton>
          ) : null}
          {canApplyNow ? (
            <ErpButton type="button" variant="secondary" size="sm" onClick={onOpenApplyModal} className="gap-1.5">
              <ArrowRightLeft className="size-3.5 text-accent" aria-hidden />
              <span>Apply Credit to Bill</span>
            </ErpButton>
          ) : null}
          <InlineButtonTabBar<CreditTab>
            ariaLabel="Supplier credit ledger"
            activeKey={activeTab}
            onChange={setActiveTab}
            size="sm"
            tone="surface"
            items={[
              { key: "sources", label: "Credit Sources", count: ledger.sources.length },
              { key: "applications", label: "Applied", count: ledger.applications.length },
            ]}
          />
        </div>
      }
    >
      <div className="mb-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <div className="rounded-xl border border-line bg-surface-2/40 px-3.5 py-2.5">
          <p className="flex items-center gap-1.5 text-[11px] font-medium text-muted">
            <Wallet className="size-3.5 text-accent" aria-hidden />
            <span>Available Supplier Credit (1125)</span>
          </p>
          <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-[var(--tint-ink-mint)]">
            {formatIdr(ledger.available_credit_balance)}
          </p>
        </div>
        <div className="rounded-xl border border-line bg-surface-2/40 px-3.5 py-2.5">
          <p className="text-[11px] font-medium text-muted">Open AP Bills Eligible</p>
          <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-ink">
            {ledger.open_bills.length} {ledger.open_bills.length === 1 ? "bill" : "bills"}
          </p>
        </div>
      </div>

      {activeTab === "sources" ? (
        <ErpTableShell
          className="rounded-xl border-line/80"
          isEmpty={ledger.sources.length === 0}
          emptyMessage="No active credit sources remaining in 1125."
          head={
            <tr>
              <th className="px-4 py-2.5">Source</th>
              <th className="px-4 py-2.5">Branch</th>
              <th className="px-4 py-2.5">Date</th>
              <th className="px-4 py-2.5 text-right">Original Credit</th>
              <th className="px-4 py-2.5 text-right">Remaining (1125)</th>
            </tr>
          }
        >
          {ledger.sources.map((src) => (
            <tr key={`${src.source_type}-${src.source_id}`} className="hover:bg-surface-2/40">
              <td className="px-4 py-3">
                <Link
                  href={src.source_type === "DEBIT_NOTE" ? `/purchasing/debit-notes/${src.source_id}` : `/purchasing/payments/${src.source_id}`}
                  className="font-mono font-semibold text-accent hover:underline"
                >
                  {src.source_number}
                </Link>
                <p className="mt-0.5 text-[11px] text-muted">
                  {src.source_type === "DEBIT_NOTE"
                    ? "Debit Note Surplus"
                    : src.payment_type === "SUPPLIER_DEPOSIT"
                      ? (src.po_number ? `Supplier Deposit (DP) · ${src.po_number}` : "Supplier Deposit (DP)")
                      : "AP Overpayment"}
                </p>
              </td>
              <td className="px-4 py-3 text-xs text-muted">{src.branch_name ?? "—"}</td>
              <td className="whitespace-nowrap px-4 py-3 font-mono text-xs tabular-nums text-muted">{formatDateId(src.date)}</td>
              <td className="whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums text-muted">{formatIdr(src.original_credit_amount)}</td>
              <td className="whitespace-nowrap px-4 py-3 text-right font-mono font-semibold tabular-nums text-[var(--tint-ink-mint)]">{formatIdr(src.remaining_amount)}</td>
            </tr>
          ))}
        </ErpTableShell>
      ) : (
        <ErpTableShell
          className="rounded-xl border-line/80"
          isEmpty={ledger.applications.length === 0}
          emptyMessage="No supplier credit applications recorded yet."
          head={
            <tr>
              <th className="px-4 py-2.5">App No</th>
              <th className="px-4 py-2.5">Supplier Bill</th>
              <th className="px-4 py-2.5">Source</th>
              <th className="px-4 py-2.5 text-right">Applied</th>
              <th className="px-4 py-2.5">By & Date</th>
            </tr>
          }
        >
          {ledger.applications.map((app) => (
            <tr key={app.id} className="hover:bg-surface-2/40">
              <td className="px-4 py-3 font-mono font-semibold text-ink">{app.application_number}</td>
              <td className="px-4 py-3">
                <Link href={`/purchasing/bills/${app.supplier_bill_id}`} className="font-mono font-semibold text-accent hover:underline">
                  {app.bill_number}
                </Link>
                {app.branch_name ? <p className="mt-0.5 text-[11px] text-muted">{app.branch_name}</p> : null}
              </td>
              <td className="px-4 py-3 font-mono text-xs text-muted">{app.source_number} ({app.source_type === "DEBIT_NOTE" ? "DN" : "APY"})</td>
              <td className="whitespace-nowrap px-4 py-3 text-right font-mono font-semibold tabular-nums text-ink">{formatIdr(app.applied_amount)}</td>
              <td className="whitespace-nowrap px-4 py-3 text-xs text-muted">
                <div>{app.applied_by_name ?? "—"}</div>
                <div className="font-mono text-[11px]">{formatDateId(app.application_date)}</div>
              </td>
            </tr>
          ))}
        </ErpTableShell>
      )}
    </ErpSplitFormSection>
  );
}
