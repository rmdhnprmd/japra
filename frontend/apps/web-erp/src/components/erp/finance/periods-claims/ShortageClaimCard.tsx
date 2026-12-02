"use client";

import type { CashBankAccountDto, EmployeeShortageClaimDto } from "@japra/api-contract";
import { useState } from "react";
import { ShortageClaimResolutionPanel } from "@/components/erp/finance/periods-claims/ShortageClaimResolutionPanel";
import { ErpDocumentCard } from "@/components/erp/shared/documents/ErpDocumentCard";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge, type ErpStatusBadgeTone } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";

const CLAIM_STATUS_TONES: Record<string, ErpStatusBadgeTone> = {
  OPEN: "danger",
  PARTIALLY_SETTLED: "warning",
  SETTLED: "mint",
  WRITTEN_OFF: "surface",
};

interface ShortageClaimCardProps {
  claim: EmployeeShortageClaimDto;
  branchAccounts: CashBankAccountDto[];
  submitting: boolean;
  onCashSettlement: (claimId: string, accountId: string, amount: number) => Promise<void>;
  onPayrollDeduction: (claimId: string, grossSalary: number, autoCap: boolean) => Promise<void>;
  onRequestWriteOff: (claimId: string, reason: string) => Promise<void>;
}

export function ShortageClaimCard({
  claim,
  branchAccounts,
  submitting,
  onCashSettlement,
  onPayrollDeduction,
  onRequestWriteOff,
}: ShortageClaimCardProps) {
  const [expanded, setExpanded] = useState(false);

  const isOpen = ["OPEN", "PARTIALLY_SETTLED"].includes(claim.status);

  return (
    <ErpDocumentCard
      className="text-xs"
      subtitle={
        <span className="font-semibold text-ink">
          {claim.employee_name ?? "Employee"} · {formatEnumLabel(claim.source_type)}
        </span>
      }
      meta={
        <span className="font-mono">
          Total: {formatIdr(claim.total_claim_amount)} · Deducted:{" "}
          {formatIdr(claim.deducted_amount)} · Remaining: {formatIdr(claim.remaining_balance)}
        </span>
      }
      headerRight={
        <div className="flex items-center gap-2">
          <ErpStatusBadge tone={CLAIM_STATUS_TONES[claim.status] ?? "surface"} mono={false}>
            {formatEnumLabel(claim.status)}
          </ErpStatusBadge>
          {isOpen ? (
            <ErpButton size="sm" onClick={() => setExpanded((prev) => !prev)}>
              Resolve Claim
            </ErpButton>
          ) : null}
        </div>
      }
      afterFooter={
        expanded ? (
          <ShortageClaimResolutionPanel
            claimId={claim.id}
            remainingBalance={claim.remaining_balance}
            branchAccounts={branchAccounts}
            submitting={submitting}
            onCashSettlement={onCashSettlement}
            onPayrollDeduction={onPayrollDeduction}
            onRequestWriteOff={onRequestWriteOff}
          />
        ) : undefined
      }
    />
  );
}
