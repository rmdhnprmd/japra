"use client";

import type { EmployeeShortageClaimDto } from "@japra/api-contract";
import { ShortageClaimCard } from "@/components/erp/finance/periods-claims/ShortageClaimCard";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";

interface ShortageClaimsPanelProps {
  claims: EmployeeShortageClaimDto[];
}

export function ShortageClaimsPanel({ claims }: ShortageClaimsPanelProps) {
  if (claims.length === 0) {
    return <ErpStatusBox message="No Employee Shortage Claims recorded in scope." />;
  }

  return (
    <div className="space-y-3">
      {claims.map((claim) => (
        <ShortageClaimCard key={claim.id} claim={claim} />
      ))}
    </div>
  );
}
