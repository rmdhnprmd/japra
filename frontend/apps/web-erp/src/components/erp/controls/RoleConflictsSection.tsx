import type { ControlsOverviewDto } from "@japra/api-contract";
import { ShieldAlert } from "lucide-react";

interface RoleConflictsSectionProps {
  conflicts: ControlsOverviewDto["role_conflicts"];
}

export function RoleConflictsSection({ conflicts }: RoleConflictsSectionProps) {
  return (
    <section className="space-y-3 rounded-2xl border border-line bg-surface p-5">
      <h2 className="flex items-center gap-2 font-display text-base font-semibold text-ink">
        <ShieldAlert className="size-4 text-warning" aria-hidden />
        <span>Peringatan Kombinasi Multi-Peran Aktif</span>
      </h2>
      {conflicts.length === 0 ? (
        <p className="text-xs text-muted">
          Tidak ada kombinasi multi-peran berisiko terdeteksi pada anggota aktif saat ini.
        </p>
      ) : (
        <div className="space-y-2.5">
          {conflicts.map((conflict) => (
            <div
              key={conflict.user_id}
              className="rounded-xl border border-warning/35 bg-tint-peach/40 p-3.5 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-ink">
                  {conflict.full_name}{" "}
                  <span className="font-normal text-muted">({conflict.branch_name ?? "Tenant Scope"})</span>
                </p>
                <div className="flex flex-wrap gap-1">
                  {conflict.roles.map((r) => (
                    <span
                      key={r}
                      className="rounded bg-surface px-2 py-0.5 font-mono text-[10.5px] font-semibold text-ink"
                    >
                      {r}
                    </span>
                  ))}
                </div>
              </div>
              <ul className="mt-2 list-disc space-y-1 pl-4 text-[11.5px] text-muted">
                {[...conflict.hard_blocks, ...conflict.warnings].map((w, idx) => (
                  <li key={idx}>{w.message}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
