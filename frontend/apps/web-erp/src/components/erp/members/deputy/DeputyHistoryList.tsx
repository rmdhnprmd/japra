import type { DeputyAssignmentListItemDto } from "@japra/api-contract";
import { ErpButton, ErpFormSectionCard } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
import { formatEnumLabel } from "@/lib/workspace/formatters";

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
    <ErpFormSectionCard
      title="Active & Past Delegations"
      headerBorder={false}
      className="space-y-3"
    >
      {deputies.length === 0 ? (
        <ErpStatusBox variant="dashed" message="No deputy approvers assigned yet." />
      ) : (
        deputies.map((d) => (
          <div
            key={d.id}
            className="flex items-start justify-between gap-3 rounded-xl border border-line bg-bg/60 p-3.5 text-xs"
          >
            <div>
              <p className="font-semibold text-ink">{d.deputy?.full_name ?? "Member"}</p>
              <p className="font-mono text-[10.5px] text-muted">
                Status: {formatEnumLabel(d.status)} · Payroll Final:{" "}
                {d.grant_payroll_final ? "Granted" : "Locked"} · Bank:{" "}
                {d.grant_bank_settlement ? "Granted" : "Locked"}
              </p>
            </div>
            {d.status === "ACTIVE" || d.status === "SCHEDULED" ? (
              <ErpButton
                variant="danger"
                size="sm"
                disabled={isPending}
                onClick={() => onRevoke(d.id)}
                className="px-2.5 text-[11px] font-medium"
              >
                Revoke
              </ErpButton>
            ) : null}
          </div>
        ))
      )}
    </ErpFormSectionCard>
  );
}
