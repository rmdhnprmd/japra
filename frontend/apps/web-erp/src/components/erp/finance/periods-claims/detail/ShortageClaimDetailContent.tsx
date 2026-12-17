"use client";

import type { CashBankAccountDto, EmployeeShortageClaimDetailDto } from "@japra/api-contract";
import { AlertCircle, BookOpen, UserRound, Wallet } from "lucide-react";
import Link from "next/link";
import { ShortageClaimResolutionPanel } from "@/components/erp/finance/periods-claims/ShortageClaimResolutionPanel";
import {
  ErpDocumentAuditCard,
  type ErpDocumentAuditEntry,
} from "@/components/erp/shared/documents/ErpDocumentAuditCard";
import {
  ErpSplitFormCanvas,
  ErpSplitFormSection,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import {
  ErpDetailField,
  ErpDetailFieldGrid,
  ErpDetailFinancialBlock,
  ErpDetailRail,
  ErpDetailRailSection,
} from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { formatDateTimeId, formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";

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
    <ErpDetailRail>
      <ErpDetailRailSection title="Claim Balance Breakdown">
        <ErpDetailFinancialBlock
          totalLabel="Total Claim Amount"
          total={claim.total_claim_amount}
          breakdownRows={[
            {
              label: "Recovered / Deducted",
              value: formatIdr(claim.deducted_amount),
              mono: true,
              tone: claim.deducted_amount > 0 ? "positive" : "muted",
            },
            {
              label: "Remaining Balance",
              value: formatIdr(claim.remaining_balance),
              mono: true,
              tone: claim.remaining_balance > 0.01 ? "danger" : "default",
            },
          ]}
        />
      </ErpDetailRailSection>

      <ErpDetailRailSection>
        <ErpDocumentAuditCard
          variant="sheet"
          entries={entries}
          timeline={claim.audit_timeline}
        />
      </ErpDetailRailSection>
    </ErpDetailRail>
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
    <ErpSplitFormCanvas>
      <ErpSplitFormSection title="Claim Overview">
        <ErpDetailFieldGrid>
          <ErpDetailField icon={UserRound} label="Employee">
            <p>{claim.employee_name ?? "Employee"}</p>
            {claim.branch_name ? (
              <p className="mt-0.5 text-xs font-normal text-muted">{claim.branch_name}</p>
            ) : null}
          </ErpDetailField>

          <ErpDetailField icon={AlertCircle} label="Origin Trigger">
            <p>{formatEnumLabel(claim.source_type)}</p>
            {claim.source_reference_id ? (
              <p className="mt-0.5 font-mono text-xs font-normal text-muted">
                Ref {claim.source_reference_id.slice(0, 8)}
              </p>
            ) : null}
          </ErpDetailField>

          <ErpDetailField icon={Wallet} label="Settlement Method">
            <p>{claim.settlement_method ? formatEnumLabel(claim.settlement_method) : "Unresolved"}</p>
            {claim.cash_bank_account_name ? (
              <p className="mt-0.5 text-xs font-normal text-muted">
                {claim.cash_bank_account_name}
              </p>
            ) : null}
          </ErpDetailField>

          <ErpDetailField
            icon={BookOpen}
            label="GL / Governance"
            mono={Boolean(claim.settlement_journal_entry_id || claim.active_write_off_approval_id)}
          >
            {claim.settlement_journal_entry_id ? (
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
            )}
            {claim.resolved_at ? (
              <p className="mt-0.5 text-xs font-normal text-muted">
                {formatDateTimeId(claim.resolved_at)}
              </p>
            ) : null}
          </ErpDetailField>
        </ErpDetailFieldGrid>
      </ErpSplitFormSection>

      {claim.active_write_off_approval_id || (isOpen && (isSelfEmployee || canResolveClaim)) || claim.resolution_notes ? (
        <ErpSplitFormSection title="Claim Resolution">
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
        </ErpSplitFormSection>
      ) : null}
    </ErpSplitFormCanvas>
  );
}
