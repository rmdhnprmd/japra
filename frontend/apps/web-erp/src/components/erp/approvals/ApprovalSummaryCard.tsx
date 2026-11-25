import type { ApprovalItemDto } from "@japra/api-contract";
import { ShieldAlert } from "lucide-react";
import { formatIdr } from "@/lib/workspace/formatters";

interface ApprovalSummaryCardProps {
  item: ApprovalItemDto;
}

export function ApprovalSummaryCard({ item }: ApprovalSummaryCardProps) {
  return (
    <>
      <div className="grid grid-cols-2 gap-3 rounded-xl border border-line bg-surface-2 p-3.5">
        <div>
          <p className="text-[10.5px] text-muted">Nominal</p>
          <p className="mt-0.5 font-mono text-sm font-semibold text-ink">
            {formatIdr(item.amount)}
          </p>
        </div>
        <div>
          <p className="text-[10.5px] text-muted">Cabang / Pembuat</p>
          <p className="mt-0.5 font-medium text-ink">
            {item.branch_name} · {item.maker_name}
          </p>
        </div>
        <div>
          <p className="text-[10.5px] text-muted">Umur Kumulatif</p>
          <p className="mt-0.5 font-mono text-ink">{item.cumulative_age_hours} jam</p>
        </div>
        <div>
          <p className="text-[10.5px] text-muted">Status &amp; Rule</p>
          <p className="mt-0.5 font-mono text-ink">
            {item.status} {item.rule_code ? `(${item.rule_code})` : ""}
          </p>
        </div>
      </div>

      {item.is_maker && !item.requires_single_owner_override ? (
        <div className="flex items-start gap-2 rounded-xl border border-warning/35 bg-tint-peach p-3 text-[11.5px] text-[var(--tint-ink-peach)]">
          <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            Anda pembuat dokumen ini sehingga tombol Approve dinonaktifkan otomatis (Anti-Self-Approval SoD).
          </span>
        </div>
      ) : null}
    </>
  );
}
