"use client";

import type { TenantSupportSessionDto } from "@japra/api-contract";
import { Check, ShieldAlert, ShieldCheck, X } from "lucide-react";
import { useCallback, useState } from "react";
import {
  ErpButton,
  ErpFormSectionCard,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { resolveErpStatusTone } from "@/components/erp/shared/utils/erpStatusTone";
import {
  approveTenantSupportSession,
  fetchTenantSupportSessions,
  rejectTenantSupportSession,
  revokeTenantSupportSession,
} from "@/lib/workspace/workspaceClient";

interface SupportAccessApprovalCardProps {
  onBeforeAction: () => void;
  onError: (data: unknown, fallback: string) => void;
  onSuccess: (message: string) => Promise<void> | void;
}

export function SupportAccessApprovalCard({
  onBeforeAction,
  onError,
  onSuccess,
}: SupportAccessApprovalCardProps) {
  const [sessions, setSessions] = useState<TenantSupportSessionDto[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [durations, setDurations] = useState<Record<string, number>>({});
  const [rejectReasons, setRejectReasons] = useState<Record<string, string>>({});

  const loadSessions = useCallback(
    async (isCurrent: () => boolean) => {
      const res = await fetchTenantSupportSessions();
      if (!isCurrent()) return;
      if (res.ok) {
        setSessions(res.data.support_sessions);
      } else {
        onError(res.data, "Failed to load support impersonation requests.");
      }
    },
    [onError],
  );

  const { loading, reload } = useErpAsyncLoad(loadSessions);

  async function handleApprove(session: TenantSupportSessionDto) {
    onBeforeAction();
    setBusyId(session.id);
    const duration = durations[session.id] ?? session.requested_duration_minutes ?? 60;
    const res = await approveTenantSupportSession(session.id, duration);
    setBusyId(null);

    if (!res.ok) {
      onError(res.data, "Unable to approve support access request.");
      return;
    }

    await reload();
    await onSuccess(
      `Read-only support access approved for ${session.operator_name} (${duration} min max).`,
    );
  }

  async function handleReject(session: TenantSupportSessionDto) {
    onBeforeAction();
    setBusyId(session.id);
    const res = await rejectTenantSupportSession(session.id, rejectReasons[session.id]);
    setBusyId(null);

    if (!res.ok) {
      onError(res.data, "Unable to reject support access request.");
      return;
    }

    await reload();
    await onSuccess(`Support access request from ${session.operator_name} was rejected.`);
  }

  async function handleRevoke(session: TenantSupportSessionDto) {
    onBeforeAction();
    setBusyId(session.id);
    const res = await revokeTenantSupportSession(session.id);
    setBusyId(null);

    if (!res.ok) {
      onError(res.data, "Unable to revoke support session.");
      return;
    }

    await reload();
    await onSuccess(`Support session for ${session.operator_name} has been revoked.`);
  }

  const pendingCount = sessions.filter((s) => s.status === "PENDING_APPROVAL").length;

  return (
    <ErpFormSectionCard
      icon={ShieldCheck}
      iconClassName="text-accent"
      title="Platform Support Read-Only Access Requests"
      description="Japra Support engineers cannot inspect your workspace without explicit Tenant Admin approval. All sessions are strictly locked to READ-ONLY at the PostgreSQL transaction level and expire automatically."
      headerBorder={false}
      className="space-y-4"
      actions={
        <ErpStatusBadge
          tone={pendingCount > 0 ? "warning" : "surface"}
          className="px-2.5 py-1 text-[10.5px]"
        >
          {pendingCount > 0 ? `${pendingCount} Pending` : `${sessions.length} Total`}
        </ErpStatusBadge>
      }
    >
      {loading ? (
        <p className="text-xs text-muted">Loading support access requests...</p>
      ) : sessions.length === 0 ? (
        <div className="rounded-xl border border-line bg-surface-2/40 px-4 py-3 text-xs text-muted">
          No active or historical platform support access requests for this workspace.
        </div>
      ) : (
        <div className="space-y-3">
          {sessions.map((s) => {
            const isBusy = busyId === s.id;
            const duration = durations[s.id] ?? s.requested_duration_minutes ?? 60;

            return (
              <div
                key={s.id}
                className="space-y-3 rounded-xl border border-line bg-surface-2/40 p-4 text-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-ink">
                      {s.operator_name}{" "}
                      <span className="font-mono font-normal text-muted">({s.operator_email})</span>
                    </p>
                    <p className="mt-1 text-ink/90">{s.reason}</p>
                    <p className="mt-1 font-mono text-[11px] text-muted">
                      Requested: {new Date(s.created_at).toLocaleString()} · Max{" "}
                      {s.requested_duration_minutes}m read-only
                      {s.approval_expires_at && s.status === "PENDING_APPROVAL"
                        ? ` · Approval TTL until ${new Date(s.approval_expires_at).toLocaleString()}`
                        : ""}
                      {s.session_expires_at && s.status === "ACTIVE"
                        ? ` · Session expires ${new Date(s.session_expires_at).toLocaleString()}`
                        : ""}
                    </p>
                  </div>

                  <ErpStatusBadge
                    tone={resolveErpStatusTone(
                      s.status,
                      {
                        PENDING_APPROVAL: "warning",
                        APPROVED: "sky",
                        ACTIVE: "mint",
                        REJECTED: "danger",
                        REVOKED: "danger",
                      },
                      "surface",
                    )}
                  >
                    {s.status}
                  </ErpStatusBadge>
                </div>

                {s.status === "PENDING_APPROVAL" ? (
                  <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
                    <ErpSelect
                      aria-label="Approved session duration"
                      value={String(duration)}
                      onChange={(e) =>
                        setDurations((prev) => ({
                          ...prev,
                          [s.id]: Number(e.target.value),
                        }))
                      }
                      className="w-36"
                    >
                      <option value="15">15 minutes</option>
                      <option value="30">30 minutes</option>
                      <option value="60">60 minutes (max)</option>
                    </ErpSelect>

                    <ErpInput
                      value={rejectReasons[s.id] ?? ""}
                      onChange={(e) =>
                        setRejectReasons((prev) => ({
                          ...prev,
                          [s.id]: e.target.value,
                        }))
                      }
                      placeholder="Optional rejection reason..."
                      className="min-w-48 flex-1"
                    />

                    <ErpButton
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleApprove(s)}
                      className="min-h-8 gap-1 px-3"
                    >
                      <Check className="size-3.5" aria-hidden />
                      Approve Read-Only
                    </ErpButton>

                    <ErpButton
                      type="button"
                      variant="secondary"
                      disabled={isBusy}
                      onClick={() => void handleReject(s)}
                      className="min-h-8 gap-1 px-3 text-danger-ink"
                    >
                      <X className="size-3.5" aria-hidden />
                      Reject
                    </ErpButton>
                  </div>
                ) : null}

                {s.status === "APPROVED" || s.status === "ACTIVE" ? (
                  <div className="flex items-center justify-between gap-2 border-t border-line pt-3">
                    <span className="inline-flex items-center gap-1.5 text-[11px] text-muted">
                      <ShieldAlert className="size-3.5 text-warning" aria-hidden />
                      PostgreSQL READ-ONLY lock enforced. Revoke anytime to terminate immediately.
                    </span>
                    <ErpButton
                      type="button"
                      variant="secondary"
                      disabled={isBusy}
                      onClick={() => void handleRevoke(s)}
                      className="min-h-8 px-3 text-danger-ink"
                    >
                      Revoke Access
                    </ErpButton>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </ErpFormSectionCard>
  );
}
