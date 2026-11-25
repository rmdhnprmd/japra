"use client";

import type { ControlsApprovalRuleDto } from "@japra/api-contract";
import { SlidersHorizontal } from "lucide-react";
import { useState, useTransition } from "react";
import { updateApprovalRule } from "@/lib/workspace/workspaceClient";
import { ApprovalRuleRow, type RuleDraft } from "./ApprovalRuleRow";

function buildDefaultDraft(rule: ControlsApprovalRuleDto): RuleDraft {
  return {
    managerLimit: String(Math.round(rule.manager_limit)),
    hardCap: String(Math.round(rule.hard_cap)),
    branchSla: String(rule.branch_sla_business_days),
    taSla: String(rule.ta_sla_business_days),
    onlinePin: "",
  };
}

interface ApprovalRulesTableProps {
  rules: ControlsApprovalRuleDto[];
  onBeforeAction: () => void;
  onError: (data: unknown, fallback: string) => void;
  onSaved: (message: string) => Promise<void> | void;
}

export function ApprovalRulesTable({
  rules,
  onBeforeAction,
  onError,
  onSaved,
}: ApprovalRulesTableProps) {
  const [isPending, startTransition] = useTransition();
  const [drafts, setDrafts] = useState<Record<string, RuleDraft>>({});

  function getDraft(rule: ControlsApprovalRuleDto): RuleDraft {
    return drafts[rule.id] ?? buildDefaultDraft(rule);
  }

  function updateDraft(rule: ControlsApprovalRuleDto, patch: Partial<RuleDraft>) {
    setDrafts((prev) => ({
      ...prev,
      [rule.id]: { ...(prev[rule.id] ?? buildDefaultDraft(rule)), ...patch },
    }));
  }

  function handleRuleSave(rule: ControlsApprovalRuleDto) {
    const draft = getDraft(rule);
    onBeforeAction();
    startTransition(async () => {
      const res = await updateApprovalRule(rule.id, {
        manager_limit: Number(draft.managerLimit || 0),
        hard_cap: Number(draft.hardCap || 0),
        branch_sla_business_days: Number(draft.branchSla || 1),
        ta_sla_business_days: Number(draft.taSla || 1),
        online_pin: draft.onlinePin.trim() || undefined,
      });

      if (!res.ok) {
        onError(res.data, "Gagal memperbarui aturan persetujuan.");
        return;
      }

      setDrafts((prev) => {
        const next = { ...prev };
        delete next[rule.id];
        return next;
      });

      const escalated = Number(res.data.in_flight_escalated_count ?? 0);
      const direction = String(res.data.direction ?? "UPDATED");
      await onSaved(
        direction === "TIGHTENED" && escalated > 0
          ? `Batas ${rule.transaction_type} diperketat. ${escalated} item pending di atas batas baru otomatis dieskalasi ke Tenant Admin.`
          : `Aturan persetujuan ${rule.transaction_type} berhasil diperbarui (${direction}).`,
      );
    });
  }

  return (
    <section className="space-y-3 rounded-2xl border border-line bg-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 font-display text-base font-semibold text-ink">
            <SlidersHorizontal className="size-4 text-accent" aria-hidden />
            <span>Approval Rules (Batas Manajer, Hard Cap &amp; SLA Hari Kerja)</span>
          </h2>
          <p className="mt-0.5 text-xs text-muted">
            Memperketat batas langsung aktif tanpa PIN dan otomatis mengeskalasi dokumen pending
            yang melampaui batas baru. Melonggarkan batas wajib 2FA + Auditor Email terverifikasi +
            PIN Online TA.
          </p>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[780px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-line font-mono text-[10.5px] uppercase tracking-wider text-muted">
              <th className="py-2.5 pr-3">Jenis Transaksi</th>
              <th className="px-3 py-2.5">Batas Manajer (IDR)</th>
              <th className="px-3 py-2.5">Hard Cap (IDR)</th>
              <th className="px-3 py-2.5">SLA Cabang (HK)</th>
              <th className="px-3 py-2.5">SLA TA (HK)</th>
              <th className="px-3 py-2.5">PIN Online (jika longgar)</th>
              <th className="py-2.5 pl-3 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rules.map((rule) => (
              <ApprovalRuleRow
                key={rule.id}
                rule={rule}
                draft={getDraft(rule)}
                isPending={isPending}
                onChange={(patch) => updateDraft(rule, patch)}
                onSave={() => handleRuleSave(rule)}
              />
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
