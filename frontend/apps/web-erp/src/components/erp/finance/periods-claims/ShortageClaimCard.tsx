"use client";

import type { EmployeeShortageClaimDto } from "@japra/api-contract";
import Link from "next/link";
import {
  formatClaimNumber,
  PERIODS_CLAIMS_ROUTES,
} from "@/components/erp/finance/periods-claims/periodsClaimsUtils";
import { CLAIM_STATUS_TONES } from "@/components/erp/finance/shared/financeStatusTones";
import { ErpDocumentCard } from "@/components/erp/shared/documents/ErpDocumentCard";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";

interface ShortageClaimCardProps {
  claim: EmployeeShortageClaimDto;
}

export function ShortageClaimCard({ claim }: ShortageClaimCardProps) {
  const detailHref = PERIODS_CLAIMS_ROUTES.shortageClaimDetail(claim.id);
  const claimNumber = formatClaimNumber(claim.id);

  return (
    <ErpDocumentCard
      documentNumber={
        <Link href={detailHref} className="hover:underline">
          {claimNumber}
        </Link>
      }
      badges={
        <ErpStatusBadge tone={CLAIM_STATUS_TONES[claim.status] ?? "surface"} mono={false}>
          {formatEnumLabel(claim.status)}
        </ErpStatusBadge>
      }
      subtitle={`${claim.employee_name ?? "Employee"} · ${formatEnumLabel(claim.source_type)}`}
      meta={claim.branch_name ?? "Branch"}
      totalAmount={formatIdr(claim.total_claim_amount)}
      breakdown={
        claim.settlement_method ? formatEnumLabel(claim.settlement_method) : undefined
      }
      summarySlot={`Deducted ${formatIdr(claim.deducted_amount)} · Remaining ${formatIdr(claim.remaining_balance)}`}
      detailHref={detailHref}
    />
  );
}
