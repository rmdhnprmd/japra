import type { AuditorOversightSummaryDto } from "@japra/api-contract";
import { formatDateTimeId, formatIdr } from "@/lib/workspace/formatters";

interface AuditorSummaryGridProps {
  summary: AuditorOversightSummaryDto;
}

interface SummaryField {
  label: string;
  value: string;
  mono?: boolean;
}

/**
 * Displays zero-PII aggregate Owner Payroll batch metadata for external auditor review.
 */
export function AuditorSummaryGrid({ summary }: AuditorSummaryGridProps) {
  const fields: SummaryField[] = [
    {
      label: "Perusahaan / Tenant",
      value: summary.tenant_legal_name ?? summary.tenant_display_name ?? "-",
    },
    {
      label: "Nomor Batch & Periode",
      value: `${summary.batch_number} · ${summary.period_year_month}`,
      mono: true,
    },
    {
      label: "Cakupan & Penerima",
      value: `${summary.batch_scope} (${summary.recipient_count} penerima)`,
    },
    {
      label: "Status Saat Ini",
      value: summary.status,
      mono: true,
    },
    {
      label: "Total Gross",
      value: formatIdr(summary.total_gross_amount),
      mono: true,
    },
    {
      label: "Total Net Take-Home",
      value: formatIdr(summary.total_net_amount),
      mono: true,
    },
  ];

  return (
    <>
      <div className="grid gap-3 rounded-xl border border-line bg-surface-2/60 p-4 sm:grid-cols-2">
        {fields.map((field) => (
          <div key={field.label}>
            <p className="text-muted">{field.label}</p>
            <p className={`${field.mono ? "font-mono " : ""}font-semibold text-ink`}>
              {field.value}
            </p>
          </div>
        ))}
      </div>

      <p className="text-[11px] text-muted">
        Demi kepatuhan privasi (Nol PII staf lain), halaman ini hanya menampilkan agregat batch
        Owner Payroll tanpa daftar karyawan reguler. Batas waktu:{" "}
        <strong className="text-ink">
          {summary.expires_at ? formatDateTimeId(summary.expires_at) : "-"}
        </strong>
        .
      </p>
    </>
  );
}
