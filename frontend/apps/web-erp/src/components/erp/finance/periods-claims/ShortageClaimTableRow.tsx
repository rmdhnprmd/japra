"use client";

import type { EmployeeShortageClaimDto } from "@japra/api-contract";
import Link from "next/link";
import {
  formatClaimNumber,
  PERIODS_CLAIMS_ROUTES,
} from "@/components/erp/finance/periods-claims/periodsClaimsUtils";
import { CLAIM_STATUS_TONES } from "@/components/erp/finance/shared/financeStatusTones";
import { ErpProgressBar } from "@/components/erp/shared/ui/ErpProgressBar";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";

interface ShortageClaimTableRowProps {
  claim: EmployeeShortageClaimDto;
}

/**
 * Desktop register row for an Employee Shortage Claim.
 */
export function ShortageClaimTableRow({ claim }: ShortageClaimTableRowProps) {
  const detailHref = PERIODS_CLAIMS_ROUTES.shortageClaimDetail(claim.id);
  const claimNumber = formatClaimNumber(claim.id);
  const hasRemaining = claim.remaining_balance > 0;

  return (
    <tr className="transition-colors duration-150 hover:bg-surface-2/40">
      <td className="py-3.5 pl-4 pr-3 align-middle">
        <Link
          href={detailHref}
          className="whitespace-nowrap font-mono text-[12.5px] font-semibold text-ink underline-offset-4 transition-colors hover:text-accent hover:underline"
        >
          {claimNumber}
        </Link>
        <p className="mt-0.5 text-[11px] text-muted">
          {formatEnumLabel(claim.source_type)}
        </p>
      </td>

      <td className="px-3 py-3.5 align-middle text-xs">
        <span className="font-medium text-ink">{claim.employee_name ?? "Employee"}</span>
        <p className="mt-0.5 text-[11px] text-muted">{claim.branch_name ?? "Branch"}</p>
      </td>

      <td className="px-3 py-3.5 align-middle">
        <div className="w-32">
          <div className="flex items-center justify-between gap-2 text-[11px] text-muted">
            <span>
              {claim.settlement_method
                ? formatEnumLabel(claim.settlement_method)
                : "Pending"}
            </span>
            <span className="font-mono tabular-nums text-ink/85">
              {formatIdr(claim.deducted_amount)}
            </span>
          </div>
          <ErpProgressBar
            className="mt-1.5"
            height="xs"
            trackTone="line"
            tone="positive"
            max={Math.max(claim.total_claim_amount, 1)}
            value={claim.deducted_amount}
            hideEmptyFill
          />
        </div>
      </td>

      <td className="whitespace-nowrap px-3 py-3.5 text-right align-middle font-mono text-[12.5px] tabular-nums text-muted">
        {formatIdr(claim.total_claim_amount)}
      </td>

      <td className="whitespace-nowrap px-3 py-3.5 text-right align-middle font-mono text-[12.5px] font-semibold tabular-nums">
        {hasRemaining ? (
          <span className="text-danger">{formatIdr(claim.remaining_balance)}</span>
        ) : (
          <span className="font-sans text-xs font-medium text-positive">Settled</span>
        )}
      </td>

      <td className="whitespace-nowrap py-3.5 pl-3 pr-4 text-right align-middle">
        <ErpStatusBadge tone={CLAIM_STATUS_TONES[claim.status] ?? "surface"} mono={false}>
          {formatEnumLabel(claim.status)}
        </ErpStatusBadge>
      </td>
    </tr>
  );
}
