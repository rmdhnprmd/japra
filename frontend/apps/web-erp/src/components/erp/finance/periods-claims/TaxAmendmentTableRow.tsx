"use client";

import type { TaxAmendmentRecordDto } from "@japra/api-contract";
import Link from "next/link";
import { formatYearMonth } from "@/components/erp/finance/periods-claims/formatPeriodMonth";
import {
  buildTaxAmendmentQuickActions,
  PERIODS_CLAIMS_ROUTES,
} from "@/components/erp/finance/periods-claims/periodsClaimsUtils";
import { TAX_AMENDMENT_TONES } from "@/components/erp/finance/shared/financeStatusTones";
import { ErpRowActionMenu } from "@/components/erp/shared/ui/ErpRowActionMenu";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatDateId, formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";

interface TaxAmendmentTableRowProps {
  record: TaxAmendmentRecordDto;
}

/**
 * Desktop register row for a Tax Amendment (SPT Pembetulan) filing.
 */
export function TaxAmendmentTableRow({ record }: TaxAmendmentTableRowProps) {
  const detailHref = PERIODS_CLAIMS_ROUTES.taxAmendmentDetail(record.id);
  const quickActions = buildTaxAmendmentQuickActions(record);

  return (
    <tr className="transition-colors duration-150 hover:bg-surface-2/40">
      <td className="py-3.5 pl-4 pr-3 align-middle">
        <Link
          href={detailHref}
          className="whitespace-nowrap text-[13px] font-semibold text-ink underline-offset-4 transition-colors hover:text-accent hover:underline"
        >
          {formatEnumLabel(record.tax_type)} · {formatYearMonth(record.original_period_ym)}
        </Link>
        <p className="mt-0.5 text-[11px] text-muted">
          Created {formatDateId(record.created_at)}
        </p>
      </td>

      <td className="px-3 py-3.5 align-middle text-xs text-ink/85">
        <span>{record.branch_name ?? "Branch"}</span>
        {record.amended_period_ym ? (
          <p className="mt-0.5 text-[11px] text-muted">
            Amended in {formatYearMonth(record.amended_period_ym)}
          </p>
        ) : null}
      </td>

      <td className="px-3 py-3.5 align-middle text-xs">
        {record.bpe_number ? (
          <>
            <span className="font-mono font-medium text-ink">{record.bpe_number}</span>
            {record.filed_by_name ? (
              <p className="mt-0.5 text-[11px] text-muted">By {record.filed_by_name}</p>
            ) : null}
          </>
        ) : (
          <span className="text-muted">Awaiting BPE receipt</span>
        )}
      </td>

      <td className="whitespace-nowrap px-3 py-3.5 text-right align-middle font-mono text-[12.5px] tabular-nums text-muted">
        {formatIdr(record.dpp_amount)}
      </td>

      <td className="whitespace-nowrap px-3 py-3.5 text-right align-middle font-mono text-[12.5px] font-semibold tabular-nums text-ink">
        {formatIdr(record.tax_amount)}
      </td>

      <td className="whitespace-nowrap px-3 py-3.5 text-right align-middle">
        <ErpStatusBadge tone={TAX_AMENDMENT_TONES[record.status] ?? "surface"} mono={false}>
          {formatEnumLabel(record.status)}
        </ErpStatusBadge>
      </td>

      <td className="w-12 whitespace-nowrap py-3.5 pl-2 pr-4 text-right align-middle">
        <ErpRowActionMenu
          ariaLabel={`Actions for tax amendment ${record.original_period_ym}`}
          items={quickActions}
        />
      </td>
    </tr>
  );
}
