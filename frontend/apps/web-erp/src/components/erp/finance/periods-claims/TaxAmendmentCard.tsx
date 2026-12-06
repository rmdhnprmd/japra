"use client";

import type { TaxAmendmentRecordDto } from "@japra/api-contract";
import { Download } from "lucide-react";
import Link from "next/link";
import { formatYearMonth } from "@/components/erp/finance/periods-claims/formatPeriodMonth";
import { TAX_AMENDMENT_TONES } from "@/components/erp/finance/shared/financeStatusTones";
import { ErpDocumentCard } from "@/components/erp/shared/documents/ErpDocumentCard";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import type { ErpRowActionItem } from "@/components/erp/shared/ui/ErpRowActionMenu";
import { formatDateId, formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";

interface TaxAmendmentCardProps {
  record: TaxAmendmentRecordDto;
}

export function TaxAmendmentCard({ record }: TaxAmendmentCardProps) {
  const detailHref = `/finance/periods/tax-amendments/${record.id}`;

  const quickActions: ErpRowActionItem[] = [
    {
      id: "export-csv",
      label: "Export CSV",
      icon: Download,
      onSelect: () => {
        const link = document.createElement("a");
        link.href = `/api/finance/tax-amendments/${record.id}/export`;
        link.download = "";
        link.rel = "noopener noreferrer";
        document.body.appendChild(link);
        link.click();
        link.remove();
      },
    },
  ];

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
