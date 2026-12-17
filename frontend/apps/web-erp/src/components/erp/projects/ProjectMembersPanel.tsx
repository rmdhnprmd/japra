"use client";

import type { ProjectMemberDto, ProjectsOverviewResponse } from "@japra/api-contract";
import { Trash2, UserPlus } from "lucide-react";
import { useState } from "react";
import {
  ErpButton,
  ErpFormField,
  ErpFormSectionCard,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
import { formatIdr } from "@/lib/workspace/formatters";

interface ProjectMembersPanelProps {
  members: ProjectMemberDto[];
  users: ProjectsOverviewResponse["lookups"]["users"];
  branchId: string;
  canManage: boolean;
  readOnly: boolean;
  submitting: boolean;
  onUpsertMember: (payload: {
    user_id: string;
    role_label: string;
    hourly_billing_rate: number | null;
    cost_rate_per_hour: number | null;
  }) => Promise<boolean>;
  onRemoveMember: (memberId: string) => Promise<void>;
}

export function ProjectMembersPanel({
  members,
  users,
  branchId,
  canManage,
  readOnly,
  submitting,
  onUpsertMember,
  onRemoveMember,
}: ProjectMembersPanelProps) {
  const [userId, setUserId] = useState("");
  const [roleLabel, setRoleLabel] = useState("PROJECT_MEMBER");
  const [hourlyRate, setHourlyRate] = useState("");
  const [costRate, setCostRate] = useState("");

  const eligibleUsers = users.filter((u) => !u.branch_id || u.branch_id === branchId);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!userId) return;
    const ok = await onUpsertMember({
      user_id: userId,
      role_label: roleLabel.trim() || "PROJECT_MEMBER",
      hourly_billing_rate: hourlyRate.trim() ? Number(hourlyRate) : null,
      cost_rate_per_hour: costRate.trim() ? Number(costRate) : null,
    });
    if (ok) {
      setUserId("");
      setHourlyRate("");
      setCostRate("");
    }
  }

  return (
    <ErpFormSectionCard
      title={`Assigned Team (${members.length})`}
      titleAs="h3"
      description="Project role labels & optional hourly billing override."
      descriptionClassName="text-xs"
      headerBorder={false}
      className="space-y-3 p-4"
    >
      {members.length === 0 ? (
        <ErpStatusBox variant="dashed" message="No team members assigned yet." className="px-3 py-4" />
      ) : (
        <div className="divide-y divide-line/70 rounded-xl border border-line bg-surface-2/40">
          {members.map((m) => (
            <div key={m.id} className="flex items-center justify-between gap-3 px-3 py-2 text-xs">
              <div>
                <p className="font-medium text-ink">{m.full_name}</p>
                <p className="font-mono text-[11px] text-muted">
                  {m.role_label} · Bill: {m.hourly_billing_rate !== null ? `${formatIdr(m.hourly_billing_rate)}/hr` : "Default"} · Cost:{" "}
                  {m.cost_rate_per_hour !== null && m.cost_rate_per_hour !== undefined ? `${formatIdr(m.cost_rate_per_hour)}/hr` : "Rp 0"}
                </p>
              </div>
              {canManage && !readOnly ? (
                <ErpButton
                  type="button"
                  size="xs"
                  variant="ghost"
                  disabled={submitting}
                  onClick={() => void onRemoveMember(m.id)}
                  aria-label={`Remove ${m.full_name}`}
                >
                  <Trash2 className="size-3.5 text-danger-ink" aria-hidden />
                </ErpButton>
              ) : null}
            </div>
          ))}
        </div>
      )}

      {canManage && !readOnly ? (
        <form onSubmit={handleAdd} className="grid gap-2 border-t border-line pt-3 sm:grid-cols-12 sm:items-end">
          <div className="sm:col-span-4">
            <ErpFormField label="Assign User">
              <ErpSelect value={userId} onChange={(e) => setUserId(e.target.value)} required>
                <option value="">Select member...</option>
                {eligibleUsers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.full_name}
                  </option>
                ))}
              </ErpSelect>
            </ErpFormField>
          </div>
          <div className="sm:col-span-2">
            <ErpFormField label="Role">
              <ErpInput
                value={roleLabel}
                onChange={(e) => setRoleLabel(e.target.value)}
                placeholder="CONSULTANT"
              />
            </ErpFormField>
          </div>
          <div className="sm:col-span-2">
            <ErpFormField label="Bill Rate">
              <ErpInput
                mono
                type="number"
                min="0"
                value={hourlyRate}
                onChange={(e) => setHourlyRate(e.target.value)}
                placeholder="Auto"
              />
            </ErpFormField>
          </div>
          <div className="sm:col-span-2">
            <ErpFormField label="Cost Rate">
              <ErpInput
                mono
                type="number"
                min="0"
                value={costRate}
                onChange={(e) => setCostRate(e.target.value)}
                placeholder="0"
              />
            </ErpFormField>
          </div>
          <div className="sm:col-span-2">
            <ErpButton type="submit" variant="secondary" size="sm" className="w-full" disabled={submitting || !userId}>
              <UserPlus className="size-3.5" aria-hidden /> Assign
            </ErpButton>
          </div>
        </form>
      ) : null}
    </ErpFormSectionCard>
  );
}
