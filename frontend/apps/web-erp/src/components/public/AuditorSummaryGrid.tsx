import type { AuditorOversightSummaryDto } from "@japra/api-contract";
import { Building2, CalendarClock, Coins, Hash, Info, Users, Wallet } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { formatDateTimeId, formatIdr } from "@/lib/workspace/formatters";

interface AuditorSummaryGridProps {
  summary: AuditorOversightSummaryDto;
}

interface SummaryField {
  label: string;
  value: string;
  mono?: boolean;
  icon: LucideIcon;
  span?: boolean;
}

/**
 * Displays zero-PII aggregate Owner Payroll batch metadata for external auditor review.
 */
export function AuditorSummaryGrid({ summary }: AuditorSummaryGridProps) {
  const fields: SummaryField[] = [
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
      <div className="grid gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-2">
        {fields.map((field) => (
          <div
            key={field.label}
            className="flex items-start gap-2.5 bg-surface-2/80 p-3.5"
          >
            <field.icon className="mt-0.5 size-3.5 shrink-0 text-muted/70" aria-hidden />
            <div className="min-w-0">
              <p className="text-[10.5px] text-muted">{field.label}</p>
              <p
                className={`${field.mono ? "font-mono " : ""}mt-0.5 font-semibold leading-snug text-ink`}
              >
                {field.value}
              </p>
            </div>
          </div>
        ))}
      </div>

      {/* Expiry + privacy note */}
      <div className="flex items-start gap-2 rounded-lg bg-surface-2/40 px-3 py-2.5 text-[11px] text-muted">
        <CalendarClock className="mt-px size-3.5 shrink-0 text-muted/60" aria-hidden />
        <p className="leading-relaxed">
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
        </p>
      </div>
    </>
  );
}
