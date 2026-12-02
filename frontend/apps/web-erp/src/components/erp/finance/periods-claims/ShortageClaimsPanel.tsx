"use client";

import type { CashBankAccountDto, EmployeeShortageClaimDto } from "@japra/api-contract";
import { ShortageClaimCard } from "@/components/erp/finance/periods-claims/ShortageClaimCard";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";

interface ShortageClaimsPanelProps {
  claims: EmployeeShortageClaimDto[];
  accounts: CashBankAccountDto[];
  submitting: boolean;
  onCashSettlement: (claimId: string, accountId: string, amount: number) => Promise<void>;
  onPayrollDeduction: (claimId: string, grossSalary: number, autoCap: boolean) => Promise<void>;
  onRequestWriteOff: (claimId: string, reason: string) => Promise<void>;
}

export function ShortageClaimsPanel({
  claims,
  accounts,
  submitting,
  onCashSettlement,
  onPayrollDeduction,
  onRequestWriteOff,
}: ShortageClaimsPanelProps) {
  if (claims.length === 0) {
    return <ErpStatusBox message="No Employee Shortage Claims recorded in scope." />;
  }

  return (
    <div className="space-y-3">
      {claims.map((claim) => (
        <ShortageClaimCard
          key={claim.id}
          claim={claim}
          branchAccounts={accounts.filter((account) => account.branch_id === claim.branch_id)}
          submitting={submitting}
          onCashSettlement={onCashSettlement}
          onPayrollDeduction={onPayrollDeduction}
          onRequestWriteOff={onRequestWriteOff}
        />
      ))}
    </div>
  );
}
