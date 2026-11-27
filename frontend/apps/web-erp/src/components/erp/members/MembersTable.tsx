"use client";

import type { MemberSummaryDto } from "@japra/api-contract";
import { ArrowRightLeft, Mail, UserMinus } from "lucide-react";

interface MembersTableProps {
  members: MemberSummaryDto[];
  loading: boolean;
  isPending: boolean;
  currentUserIsPrimaryTa: boolean;
  onRequestEditEmail: (member: MemberSummaryDto) => void;
  onRequestMove: (member: MemberSummaryDto) => void;
  onDeactivate: (member: MemberSummaryDto) => void;
}

export function MembersTable({
  members,
  loading,
  isPending,
  currentUserIsPrimaryTa,
  onRequestEditEmail,
  onRequestMove,
  onDeactivate,
}: MembersTableProps) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
      <table className="w-full text-left text-xs">
        <thead className="border-b border-line bg-bg/60 font-mono text-[10.5px] uppercase text-muted">
          <tr>
            <th className="px-4 py-3">Member</th>
            <th className="px-4 py-3">Branch</th>
            <th className="px-4 py-3">Roles &amp; SoD</th>
            <th className="px-4 py-3">Guard Status</th>
            <th className="px-4 py-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {loading ? (
            <tr>
              <td colSpan={5} className="px-4 py-6 text-center text-muted">
                Loading members...
              </td>
            </tr>
          ) : (
            members.map((m) => {
              const isPrimaryTa = m.roles.some((r) => r.code === "TENANT_ADMIN");
              const isTa = isPrimaryTa || m.roles.some((r) => r.code === "CO_ADMIN");
              const canEditEmail = m.status !== "DEACTIVATED" && (!isPrimaryTa || currentUserIsPrimaryTa);
              const hasClaim = Number(m.open_shortage_claim_balance) > 0;
              return (
                <tr key={m.id} className="hover:bg-surface-2/40">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      {m.avatar_data_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={m.avatar_data_url}
                          alt={m.full_name}
                          className="size-8 shrink-0 rounded-full border border-line object-cover"
                        />
                      ) : null}
                      <div>
                        <p className="font-semibold text-ink">{m.full_name}</p>
                        <p className="font-mono text-[10.5px] text-muted">
                          {m.email ?? `Staff ID: ${m.staff_id ?? m.username}`}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    {m.branch ? (
                      <div>
                        <p className="font-medium text-ink">{m.branch.name}</p>
                        <p className="font-mono text-[10px] text-muted">{m.branch.code}</p>
                      </div>
                    ) : (
                      <span className="font-mono text-[10.5px] text-muted">All Branches (HQ)</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      {m.roles.map((r) => (
                        <span
                          key={r.id}
                          className="rounded border border-line bg-bg px-1.5 py-0.5 font-mono text-[10px] text-ink"
                        >
                          {r.name}
                        </span>
                      ))}
                      {m.has_export_permission ? (
                        <span className="rounded bg-tint-sky px-1.5 py-0.5 font-mono text-[9.5px] text-[var(--tint-ink-sky)]">
                          Export
                        </span>
                      ) : null}
                      {m.active_deputy ? (
                        <span className="rounded bg-tint-lavender px-1.5 py-0.5 font-mono text-[9.5px] text-[var(--tint-ink-lavender)]">
                          Deputy
                        </span>
                      ) : null}
                    </div>
                    {m.sod_evaluation.status !== "CLEAN" ? (
                      <p className="mt-1 font-mono text-[10px] text-warning">
                        SoD {m.sod_evaluation.status} ({m.sod_evaluation.conflicts.length})
                      </p>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 font-mono text-[10.5px]">
                    <span
                      className={`rounded-full px-2 py-0.5 ${
                        m.status === "ACTIVE"
                          ? "bg-tint-mint text-[var(--tint-ink-mint)]"
                          : "bg-bg text-muted"
                      }`}
                    >
                      {m.status}
                    </span>
                    {m.requires_signature ? (
                      <p
                        className={`mt-1 text-[10px] ${
                          m.has_signature ? "text-positive" : "text-warning"
                        }`}
                      >
                        {m.has_signature ? "Signature Saved" : "Signature Missing"}
                      </p>
                    ) : null}
                    {m.has_open_pos_shift ? <p className="mt-1 text-warning">POS Shift Open</p> : null}
                    {hasClaim ? (
                      <p className="mt-1 text-danger">
                        Shortage Claim: Rp {Number(m.open_shortage_claim_balance).toLocaleString("id-ID")}
                      </p>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {canEditEmail || (!isTa && m.status === "ACTIVE") ? (
                      <div className="inline-flex items-center gap-1.5">
                        {canEditEmail ? (
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => onRequestEditEmail(m)}
                            className="inline-flex items-center gap-1 rounded-lg border border-line px-2.5 py-1.5 text-[11px] font-medium text-ink hover:border-line-strong"
                          >
                            <Mail className="size-3" aria-hidden />
                            <span>Edit Email</span>
                          </button>
                        ) : null}
                        {!isTa && m.status === "ACTIVE" ? (
                          <>
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => onRequestMove(m)}
                              className="inline-flex items-center gap-1 rounded-lg border border-line px-2.5 py-1.5 text-[11px] font-medium text-ink hover:border-line-strong"
                            >
                              <ArrowRightLeft className="size-3" aria-hidden />
                              <span>Move</span>
                            </button>
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => onDeactivate(m)}
                              className="inline-flex items-center gap-1 rounded-lg border border-danger-border bg-danger-soft px-2.5 py-1.5 text-[11px] font-medium text-danger-ink"
                            >
                              <UserMinus className="size-3" aria-hidden />
                              <span>Deactivate</span>
                            </button>
                          </>
                        ) : null}
                      </div>
                    ) : (
                      <span className="font-mono text-[10px] text-muted">—</span>
                    )}
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}
