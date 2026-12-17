"use client";

import type {
  AssetApprovalDecision,
  AssetMaintenanceScheduleRecord,
  AssetMaintenanceTicketRecord,
} from "@japra/api-contract";
import { Wrench } from "lucide-react";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSlaBadge } from "@/components/erp/shared/sla/ErpSlaBadge";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpTableEmptyRow, ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { formatDateId, formatIdr } from "@/lib/workspace/formatters";
import { TICKET_STATUS_META } from "./assetStatusMeta";
import { MaintenanceSchedulesTable } from "./MaintenanceSchedulesTable";

interface AssetMaintenanceTabProps {
  schedules: AssetMaintenanceScheduleRecord[];
  tickets: AssetMaintenanceTicketRecord[];
  canManage: boolean;
  canApproveTier1: boolean;
  canApproveTier2: boolean;
  submitting: boolean;
  onOpenNewSchedule: () => void;
  onOpenNewTicket: () => void;
  onToggleSchedule: (s: AssetMaintenanceScheduleRecord) => void;
  onSubmitTicket: (t: AssetMaintenanceTicketRecord) => void;
  onDecideTicket: (t: AssetMaintenanceTicketRecord, decision: AssetApprovalDecision) => void;
  onCompleteTicketModal: (t: AssetMaintenanceTicketRecord) => void;
  onCancelTicket: (t: AssetMaintenanceTicketRecord) => void;
}

export function AssetMaintenanceTab({
  schedules,
  tickets,
  canManage,
  canApproveTier1,
  canApproveTier2,
  submitting,
  onOpenNewSchedule,
  onOpenNewTicket,
  onToggleSchedule,
  onSubmitTicket,
  onDecideTicket,
  onCompleteTicketModal,
  onCancelTicket,
}: AssetMaintenanceTabProps) {
  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-ink">Maintenance &amp; Repair Tickets</h3>
            <p className="text-[11px] text-muted">
              Tickets with cost require Manager (&le; Limit) or Tenant Admin (&gt; Limit) approval before expense posting (COA 6302).
            </p>
          </div>
          {canManage ? (
            <ErpButton type="button" variant="primary" size="sm" onClick={onOpenNewTicket}>
              <Wrench className="size-3.5" aria-hidden /> New Service Ticket
            </ErpButton>
          ) : null}
        </div>

        <ErpTableShell
          minWidthClassName="min-w-[820px]"
          head={
            <tr>
              <th className="px-4 py-2.5">Ticket</th>
              <th className="px-4 py-2.5">Asset</th>
              <th className="px-4 py-2.5">Scheduled</th>
              <th className="px-4 py-2.5 text-right">Est. Cost</th>
              <th className="px-4 py-2.5 text-right">Actual Cost</th>
              <th className="px-4 py-2.5">Status / SoD</th>
              <th className="px-4 py-2.5 text-right">Actions</th>
            </tr>
          }
        >
          {tickets.length === 0 ? (
            <ErpTableEmptyRow colSpan={7} message="No maintenance tickets logged yet." />
          ) : (
            tickets.map((t) => {
              const meta = TICKET_STATUS_META[t.status];
              const canApproveThis =
                t.status === "PENDING_APPROVAL" &&
                ((t.approval_tier_level === 2 && canApproveTier2) ||
                  (t.approval_tier_level !== 2 && canApproveTier1));
              return (
                <tr key={t.id} className="hover:bg-bg/70">
                  <td className="px-4 py-3">
                    <p className="font-mono font-semibold text-accent">{t.ticket_number}</p>
                    <p className="text-ink">{t.title}</p>
                    {t.vendor_name ? <p className="text-[10.5px] text-muted">{t.vendor_name}</p> : null}
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-mono text-[11px] text-ink">{t.asset_code}</p>
                    <p className="text-[11px] text-muted">{t.asset_name}</p>
                  </td>
                  <td className="px-4 py-3 text-muted">{formatDateId(t.scheduled_date)}</td>
                  <td className="px-4 py-3 text-right font-mono text-ink">{formatIdr(t.estimated_cost)}</td>
                  <td className="px-4 py-3 text-right font-mono text-ink">
                    {t.actual_cost > 0 ? formatIdr(t.actual_cost) : "—"}
                    {t.journal_number ? <p className="text-[10px] text-muted">{t.journal_number}</p> : null}
                  </td>
                  <td className="px-4 py-3">
                    <ErpStatusBadge tone={meta.tone}>{meta.label}</ErpStatusBadge>
                    {t.approval_sla ? (
                      <div className="mt-1">
                        <ErpSlaBadge sla={t.approval_sla} showDueDate />
                      </div>
                    ) : null}
                    {t.approval_rule_code ? (
                      <p className="mt-1 font-mono text-[10px] text-muted">
                        T{t.approval_tier_level ?? 1} · {t.approval_rule_code}
                      </p>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex flex-wrap justify-end gap-1.5">
                      {canManage && (t.status === "OPEN" || t.status === "SCHEDULED") && t.estimated_cost > 0 ? (
                        <ErpButton type="button" size="sm" variant="secondary" disabled={submitting} onClick={() => onSubmitTicket(t)}>
                          Submit Approval
                        </ErpButton>
                      ) : null}
                      {canApproveThis ? (
                        <>
                          <ErpButton type="button" size="sm" variant="positive" disabled={submitting} onClick={() => onDecideTicket(t, "APPROVE")}>
                            Approve
                          </ErpButton>
                          <ErpButton type="button" size="sm" variant="danger" disabled={submitting} onClick={() => onDecideTicket(t, "REJECT")}>
                            Reject
                          </ErpButton>
                        </>
                      ) : null}
                      {canManage && (t.status === "APPROVED" || ((t.status === "OPEN" || t.status === "SCHEDULED") && t.estimated_cost === 0)) ? (
                        <ErpButton type="button" size="sm" variant="primary" disabled={submitting} onClick={() => onCompleteTicketModal(t)}>
                          Complete
                        </ErpButton>
                      ) : null}
                      {canManage && t.status !== "COMPLETED" && t.status !== "CANCELLED" ? (
                        <ErpButton type="button" size="sm" variant="ghost" disabled={submitting} onClick={() => onCancelTicket(t)}>
                          Cancel
                        </ErpButton>
                      ) : null}
                    </div>
                  </td>
                </tr>
              );
            })
          )}
        </ErpTableShell>
      </div>

      <MaintenanceSchedulesTable
        schedules={schedules}
        canManage={canManage}
        submitting={submitting}
        onOpenNewSchedule={onOpenNewSchedule}
        onToggleSchedule={onToggleSchedule}
      />
    </div>
  );
}
