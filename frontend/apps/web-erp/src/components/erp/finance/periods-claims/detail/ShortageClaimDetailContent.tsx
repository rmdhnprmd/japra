"use client";

import type { CashBankAccountDto, EmployeeShortageClaimDetailDto } from "@japra/api-contract";
import Link from "next/link";
import { ShortageClaimResolutionPanel } from "@/components/erp/finance/periods-claims/ShortageClaimResolutionPanel";
import {
  ErpDocumentAuditCard,
  type ErpDocumentAuditEntry,
} from "@/components/erp/shared/documents/ErpDocumentAuditCard";
import type { ErpDocumentMetaItem } from "@/components/erp/shared/documents/ErpDocumentDetailShell";
import { ErpDocumentFinancialSummaryCard } from "@/components/erp/shared/documents/ErpDocumentFinancialSummaryCard";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { formatDateTimeId, formatEnumLabel } from "@/lib/workspace/formatters";

export function buildShortageClaimMetaItems(
  claim: EmployeeShortageClaimDetailDto,
): ErpDocumentMetaItem[] {
  return [
    {
      label: "Employee",
      value: claim.employee_name ?? "Employee",
      subvalue: claim.branch_name ?? undefined,
    },
    {
      label: "Origin Trigger",
      value: formatEnumLabel(claim.source_type),
      subvalue: claim.source_reference_id ? `Ref ${claim.source_reference_id.slice(0, 8)}` : undefined,
    },
    {
      label: "Settlement Method",
      value: claim.settlement_method ? formatEnumLabel(claim.settlement_method) : "Unresolved",
      subvalue: claim.cash_bank_account_name ?? undefined,
    },
    {
      label: "GL / Governance",
      value: claim.settlement_journal_entry_id ? (
        <Link
          href={`/finance/journals/${claim.settlement_journal_entry_id}`}
          className="text-accent hover:underline"
        >
          {claim.settlement_journal_number ?? claim.settlement_journal_entry_id.slice(0, 8)} →
        </Link>
      ) : claim.active_write_off_approval_id ? (
        <Link
          href={`/approvals/${claim.active_write_off_approval_id}`}
          className="text-accent hover:underline"
        >
          Write-Off Approval →
        </Link>
      ) : (
        "No linked GL journal yet"
      ),
      subvalue: claim.resolved_at ? formatDateTimeId(claim.resolved_at) : undefined,
      mono: Boolean(claim.settlement_journal_entry_id || claim.active_write_off_approval_id),
    },
  ];
}

export function ShortageClaimDetailSidebar({
  claim,
}: {
  claim: EmployeeShortageClaimDetailDto;
}) {
  const entries: ErpDocumentAuditEntry[] = [
    {
      label: "Claim Recorded",
      actor: claim.employee_name ?? "POS / Audit Engine",
      timestamp: claim.created_at,
    },
    ...(claim.resolved_at || claim.resolved_by_name
      ? [
          {
            label: "Resolved",
            actor: claim.resolved_by_name ?? "Resolved",
            timestamp: claim.resolved_at,
            statusHint: claim.settlement_method
              ? formatEnumLabel(claim.settlement_method)
              : undefined,
          },
        ]
      : []),
  ];

  return (
    <>
      <ErpDocumentFinancialSummaryCard
        title="Claim Balance Breakdown"
        subtotal={claim.total_claim_amount}
        tax={0}
        total={claim.total_claim_amount}
        extraRows={[
          { label: "Recovered / Deducted", amount: claim.deducted_amount, tone: "success" },
          {
            label: "Remaining Balance",
            amount: claim.remaining_balance,
            tone: claim.remaining_balance > 0.01 ? "emphasis" : "default",
          },
        ]}
      />
      <ErpDocumentAuditCard entries={entries} timeline={claim.audit_timeline} />
    </>
  );
}

interface ShortageClaimDetailContentProps {
  claim: EmployeeShortageClaimDetailDto;
  branchAccounts: CashBankAccountDto[];
  isTenantAdmin: boolean;
  isSelfEmployee: boolean;
  canResolveClaim: boolean;
  submitting: boolean;
  onCashSettlement: (
    _id: string,
    accountId: string,
    amount: number,
    receiptFile?: File | null,
  ) => Promise<void>;
  onPayrollDeduction: (_id: string, grossSalary: number, autoCap: boolean) => Promise<void>;
  onRequestWriteOff: (_id: string, reason: string) => Promise<void>;
}

export function ShortageClaimDetailContent({
  claim,
  branchAccounts,
  isTenantAdmin,
  isSelfEmployee,
  canResolveClaim,
  submitting,
  onCashSettlement,
  onPayrollDeduction,
  onRequestWriteOff,
}: ShortageClaimDetailContentProps) {
  const isOpen = claim.status === "OPEN" || claim.status === "PARTIALLY_SETTLED";

  return (
    <div className="space-y-4">
      {claim.active_write_off_approval_id ? (
        <ErpCallout tone="warning" size="sm">
          Write-off request is awaiting Tier 2 Tenant Admin governance review.{" "}
          <Link
            href={`/approvals/${claim.active_write_off_approval_id}`}
            className="font-semibold underline"
          >
            Open Approval Item →
          </Link>
        </ErpCallout>
      ) : isOpen && isSelfEmployee ? (
        <ErpCallout tone="warning" size="sm">
          Segregation of Duties Policy: You cannot settle or request write-off on your own shortage claim.
        </ErpCallout>
      ) : isOpen && canResolveClaim ? (
        <ShortageClaimResolutionPanel
          claimId={claim.id}
          remainingBalance={claim.remaining_balance}
          branchAccounts={branchAccounts}
          isTenantAdmin={isTenantAdmin}
          submitting={submitting}
          onCashSettlement={onCashSettlement}
          onPayrollDeduction={onPayrollDeduction}
          onRequestWriteOff={onRequestWriteOff}
        />
      ) : null}

      {claim.resolution_notes ? (
        <ErpCallout tone="neutral" size="sm">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
              Resolution Notes
            </p>
            <p className="mt-1 whitespace-pre-wrap text-xs text-ink">{claim.resolution_notes}</p>
          </div>
        </ErpCallout>
      ) : null}
    </div>
  );
}
