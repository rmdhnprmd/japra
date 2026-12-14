"use client";

import type { TaxAmendmentRecordDto } from "@japra/api-contract";
import Link from "next/link";
import { formatYearMonth } from "@/components/erp/finance/periods-claims/formatPeriodMonth";
import {
  buildTaxAmendmentQuickActions,
  PERIODS_CLAIMS_ROUTES,
} from "@/components/erp/finance/periods-claims/periodsClaimsUtils";
import { TAX_AMENDMENT_TONES } from "@/components/erp/finance/shared/financeStatusTones";
import { ErpDocumentCard } from "@/components/erp/shared/documents/ErpDocumentCard";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatDateId, formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";

interface TaxAmendmentCardProps {
  record: TaxAmendmentRecordDto;
}

export function TaxAmendmentCard({ record }: TaxAmendmentCardProps) {
  const detailHref = PERIODS_CLAIMS_ROUTES.taxAmendmentDetail(record.id);
  const quickActions = buildTaxAmendmentQuickActions(record);

  return (
    <ErpDocumentCard
      documentNumber={
        <Link href={detailHref} className="hover:underline">
          {formatEnumLabel(record.tax_type)} · {formatYearMonth(record.original_period_ym)}
        </Link>
      }
      badges={
        <ErpStatusBadge tone={TAX_AMENDMENT_TONES[record.status] ?? "surface"} mono={false}>
          {formatEnumLabel(record.status)}
        </ErpStatusBadge>
      }
      subtitle={`${record.branch_name ?? "Branch"}${record.amended_period_ym ? ` · Amended in ${formatYearMonth(record.amended_period_ym)}` : ""}`}
      meta={`Created ${formatDateId(record.created_at)}`}
      totalAmount={formatIdr(record.tax_amount)}
      breakdown={`DPP ${formatIdr(record.dpp_amount)}`}
      summarySlot={
        record.bpe_number
          ? `BPE: ${record.bpe_number}${record.filed_by_name ? ` · By ${record.filed_by_name}` : ""}`
          : "Awaiting BPE filing receipt"
      }
      quickActions={quickActions}
      quickActionsAriaLabel={`Actions for tax amendment ${record.original_period_ym}`}
      detailHref={detailHref}
    />
  );
}
