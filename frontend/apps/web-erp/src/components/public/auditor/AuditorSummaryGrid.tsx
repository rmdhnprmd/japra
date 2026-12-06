import type { AuditorOversightSummaryDto } from "@japra/api-contract";
import { Building2, CalendarClock, Coins, Hash, Info, Users, Wallet } from "lucide-react";
import {
  OversightDetailList,
  OversightNoteBox,
  type OversightDetailItem,
} from "@/components/shared/OversightCardPrimitives";
import { formatDateTimeId, formatIdr } from "@/lib/workspace/formatters";

interface AuditorSummaryGridProps {
  summary: AuditorOversightSummaryDto;
}

/**
 * Displays zero-PII aggregate Owner Payroll batch metadata for external auditor review.
 */
export function AuditorSummaryGrid({ summary }: AuditorSummaryGridProps) {
  const fields: OversightDetailItem[] = [
    {
      label: "Company / Tenant",
      value: summary.tenant_legal_name ?? summary.tenant_display_name ?? "-",
      icon: Building2,
    },
    {
      label: "Batch Number & Period",
      value: `${summary.batch_number} · ${summary.period_year_month}`,
      mono: true,
      icon: Hash,
    },
    {
      label: "Scope & Recipients",
      value: `${summary.batch_scope} (${summary.recipient_count} ${summary.recipient_count === 1 ? "recipient" : "recipients"})`,
      icon: Users,
    },
    {
      label: "Current Status",
      value: summary.status,
      mono: true,
      icon: Info,
    },
    {
      label: "Total Gross",
      value: formatIdr(summary.total_gross_amount),
      mono: true,
      icon: Coins,
    },
    {
      label: "Total Net Take-Home",
      value: formatIdr(summary.total_net_amount),
      mono: true,
      icon: Wallet,
    },
  ];

  return (
    <>
      <OversightDetailList items={fields} columns={2} truncateValue={false} />

      {/* Expiry + privacy note */}
      <OversightNoteBox icon={CalendarClock} className="text-[11px]">
        For privacy compliance (zero staff PII), this page shows only Owner Payroll batch
        aggregates without regular employee lists.
        {summary.expires_at ? (
          <>
            {" "}
            Expires:{" "}
            <strong className="font-medium text-ink">
              {formatDateTimeId(summary.expires_at)}
            </strong>
          </>
        ) : null}
      </OversightNoteBox>
    </>
  );
}
