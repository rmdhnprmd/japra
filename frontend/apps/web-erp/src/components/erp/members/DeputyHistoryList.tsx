import type { DeputyAssignmentListItemDto } from "@japra/api-contract";

interface DeputyHistoryListProps {
  deputies: DeputyAssignmentListItemDto[];
  isPending: boolean;
  onRevoke: (deputyId: string) => void;
}

export function DeputyHistoryList({
  deputies,
  isPending,
  onRevoke,
}: DeputyHistoryListProps) {
  return (
    <div className="space-y-3 rounded-2xl border border-line bg-surface p-5">
      <h2 className="font-display text-sm font-semibold text-ink">Active &amp; Past Delegations</h2>
      {deputies.length === 0 ? (
        <p className="text-xs text-muted">No deputy approvers assigned yet.</p>
      ) : (
        deputies.map((d) => (
          <div
            key={d.id}
            className="flex items-start justify-between gap-3 rounded-xl border border-line bg-bg/60 p-3.5 text-xs"
          >
            <div>
              <p className="font-semibold text-ink">{d.deputy?.full_name ?? "Member"}</p>
              <p className="font-mono text-[10.5px] text-muted">
                Status: {d.status} · Payroll Final: {d.grant_payroll_final ? "Granted" : "Locked"} ·
                Bank: {d.grant_bank_settlement ? "Granted" : "Locked"}
              </p>
            </div>
            {d.status === "ACTIVE" || d.status === "SCHEDULED" ? (
              <button
                type="button"
                disabled={isPending}
                onClick={() => onRevoke(d.id)}
                className="rounded-lg border border-danger-border bg-danger-soft px-2.5 py-1 text-[11px] font-medium text-danger-ink"
              >
                Revoke
              </button>
            ) : null}
          </div>
        ))
      )}
    </div>
  );
}
