"use client";

import type { ApprovalItemDto } from "@japra/api-contract";
import { Lock } from "lucide-react";
import { formatDateTimeId, formatIdr } from "@/lib/workspace/formatters";

interface ApprovalsTableProps {
  items: ApprovalItemDto[];
  loading: boolean;
  hasData: boolean;
  selectedIds: Record<string, boolean>;
  onToggleSelect: (id: string, checked: boolean) => void;
  onInspect: (item: ApprovalItemDto) => void;
}

export function ApprovalsTable({
  items,
  loading,
  hasData,
  selectedIds,
  onToggleSelect,
  onInspect,
}: ApprovalsTableProps) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
      {loading || !hasData ? (
        <div className="p-6 text-xs text-muted">Memuat antrean persetujuan dari Primary DB...</div>
      ) : items.length === 0 ? (
        <div className="p-6 text-xs text-muted">Antrean pada tab ini bersih — tidak ada dokumen menunggu.</div>
      ) : (
        <table className="w-full min-w-[820px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-line font-mono text-[10.5px] uppercase tracking-wider text-muted">
              <th className="w-10 px-3 py-3 text-center">Bulk</th>
              <th className="px-3 py-3">Dokumen &amp; Cabang</th>
              <th className="px-3 py-3">Pembuat</th>
              <th className="px-3 py-3 text-right">Nominal</th>
              <th className="px-3 py-3">Status &amp; Rule</th>
              <th className="px-3 py-3">Umur / SLA</th>
              <th className="px-3 py-3 text-right">Detail</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {items.map((item) => (
              <tr key={item.id} className="hover:bg-surface-2/60">
                <td className="px-3 py-3 text-center">
                  {item.bulk_eligible ? (
                    <input
                      type="checkbox"
                      checked={Boolean(selectedIds[item.id])}
                      onChange={(e) => onToggleSelect(item.id, e.target.checked)}
                      aria-label={`Pilih ${item.subject_reference ?? item.subject_type}`}
                    />
                  ) : (
                    <span title={item.bulk_ineligible_reason ?? "Wajib tinjau individual"}>
                      <Lock className="mx-auto size-3.5 text-muted" aria-hidden />
                    </span>
                  )}
                </td>
                <td className="px-3 py-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono font-semibold text-ink">
                      {item.subject_reference ?? item.subject_type}
                    </span>
                    <span className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[10px] text-muted">
                      {item.branch_code ?? "HQ"}
                    </span>
                    <span className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[10px] text-muted">
                      Tier {item.tier_level}
                    </span>
                  </div>
                  <p className="mt-0.5 line-clamp-1 text-[11.5px] text-muted">{item.subject_summary}</p>
                </td>
                <td className="px-3 py-3">
                  <p className="font-medium text-ink">{item.maker_name}</p>
                  {item.resubmit_count > 0 ? (
                    <p className="font-mono text-[10px] text-warning">Resubmit #{item.resubmit_count}</p>
                  ) : null}
                </td>
                <td className="px-3 py-3 text-right font-mono font-semibold text-ink">
                  {formatIdr(item.amount)}
                </td>
                <td className="px-3 py-3">
                  <div className="flex flex-col gap-1">
                    <span
                      className={`inline-flex w-fit rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${
                        item.status === "APPROVED"
                          ? "bg-tint-mint text-[var(--tint-ink-mint)]"
                          : item.status === "REJECTED"
                            ? "bg-tint-rose text-[var(--tint-ink-rose)]"
                            : item.status === "ESCALATED"
                              ? "bg-tint-peach text-[var(--tint-ink-peach)]"
                              : "bg-surface-2 text-ink"
                      }`}
                    >
                      {item.status}
                    </span>
                    {item.rule_code ? (
                      <span className="font-mono text-[10px] text-muted">{item.rule_code}</span>
                    ) : null}
                  </div>
                </td>
                <td className="px-3 py-3 font-mono text-[11px]">
                  <p className={item.is_overdue ? "font-semibold text-danger" : "text-ink"}>
                    {item.is_overdue ? "OVERDUE" : "On-time"} · {item.cumulative_age_hours}j
                  </p>
                  <p className="text-[10.5px] text-muted">SLA: {formatDateTimeId(item.sla_due_at)}</p>
                </td>
                <td className="px-3 py-3 text-right">
                  <button
                    type="button"
                    onClick={() => onInspect(item)}
                    className="inline-flex min-h-8 items-center rounded-lg border border-line bg-surface-2 px-3 text-xs font-semibold text-ink hover:border-accent"
                  >
                    Tinjau
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
