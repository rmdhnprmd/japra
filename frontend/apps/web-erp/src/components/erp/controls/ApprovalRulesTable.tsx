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
        onError(res.data, "Failed to update approval rule.");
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
          ? `Tightened ${rule.transaction_type} limits. Escalated ${escalated} pending ${escalated === 1 ? "item" : "items"} above the new limit to Tenant Admin.`
          : `Updated ${rule.transaction_type} approval rule (${direction}).`,
      );
    });
  }

  return (
    <section className="space-y-3 rounded-2xl border border-line bg-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 font-display text-base font-semibold text-ink">
            <SlidersHorizontal className="size-4 text-accent" aria-hidden />
            <span>Approval Rules (Manager Limit, Hard Cap &amp; Business-Day SLA)</span>
          </h2>
          <p className="mt-0.5 text-xs text-muted">
            Tightening limits takes effect immediately without a PIN and escalates pending documents
            above the new threshold. Loosening limits requires 2FA, a verified Auditor Email, and
            the Tenant Admin Online PIN.
          </p>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[780px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-line font-mono text-[10.5px] uppercase tracking-wider text-muted">
              <th className="py-2.5 pr-3">Transaction Type</th>
              <th className="px-3 py-2.5">Manager Limit (IDR)</th>
              <th className="px-3 py-2.5">Hard Cap (IDR)</th>
              <th className="px-3 py-2.5">Branch SLA (BD)</th>
              <th className="px-3 py-2.5">TA SLA (BD)</th>
              <th className="px-3 py-2.5">Online PIN (if loosened)</th>
              <th className="py-2.5 pl-3 text-right">Action</th>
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
