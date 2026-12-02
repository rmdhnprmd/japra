"use client";

import type { ControlsApprovalRuleDto } from "@japra/api-contract";
import { SlidersHorizontal } from "lucide-react";
import { useState } from "react";
import { ErpFormSectionCard } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { updateApprovalRule } from "@/lib/workspace/workspaceClient";
import {
  ApprovalRuleRow,
  buildDefaultRuleDraft,
  isRuleDraftDirty,
  type RuleDraft,
} from "./ApprovalRuleRow";
import { ApprovalRuleMobileCard } from "./ApprovalRuleMobileCard";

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
  const { submitting: isPending, runMutation } = useErpMutation(undefined, {
    onBefore: onBeforeAction,
  });
  const [drafts, setDrafts] = useState<Record<string, RuleDraft>>({});

  function getDraft(rule: ControlsApprovalRuleDto): RuleDraft {
    return drafts[rule.id] ?? buildDefaultRuleDraft(rule);
  }

  function updateDraft(rule: ControlsApprovalRuleDto, patch: Partial<RuleDraft>) {
    setDrafts((prev) => ({
      ...prev,
      [rule.id]: { ...(prev[rule.id] ?? buildDefaultRuleDraft(rule)), ...patch },
    }));
  }

  async function handleRuleSave(rule: ControlsApprovalRuleDto) {
    const draft = getDraft(rule);
    await runMutation(
      () =>
        updateApprovalRule(rule.id, {
          manager_limit: Number(draft.managerLimit || 0),
          hard_cap: Number(draft.hardCap || 0),
          branch_sla_business_days: Number(draft.branchSla || 1),
          ta_sla_business_days: Number(draft.taSla || 1),
          online_pin: draft.onlinePin.trim() || undefined,
        }),
      {
        errorFallback: "Failed to update approval rule.",
        onError: (res) => onError(res.data, "Failed to update approval rule."),
        onSuccess: async (res) => {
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
        },
      },
    );
  }

  return (
    <ErpFormSectionCard
      icon={SlidersHorizontal}
      title="Approval Rules (Manager Limit, Hard Cap & Business-Day SLA)"
      description="Tightening limits takes effect immediately without a PIN and escalates pending documents above the new threshold. Loosening limits requires 2FA, a verified Auditor Email, and the Tenant Admin Online PIN."
      headerBorder={false}
      className="space-y-3"
    >
      <div className="space-y-3 md:hidden">
        {rules.length === 0 ? (
          <div className="rounded-xl border border-line bg-surface-2/25 px-4 py-8 text-center text-sm text-muted">
            No approval rules configured.
          </div>
        ) : (
          rules.map((rule) => {
            const draft = getDraft(rule);
            const isDirty = Boolean(drafts[rule.id]) && isRuleDraftDirty(rule, draft);

            return (
              <ApprovalRuleMobileCard
                key={rule.id}
                rule={rule}
                draft={draft}
                isDirty={isDirty}
                isPending={isPending}
                onChange={(patch) => updateDraft(rule, patch)}
                onSave={() => handleRuleSave(rule)}
              />
            );
          })
        )}
      </div>

      <div className="hidden md:block">
        <ErpTableShell
          isEmpty={rules.length === 0}
          emptyMessage="No approval rules configured."
          minWidthClassName="min-w-[780px] border-collapse"
          className="rounded-xl"
          head={
            <tr className="tracking-wider">
              <th className="py-3 pl-4 pr-2.5">Transaction Type</th>
              <th className="px-2.5 py-3 text-right">Manager Limit</th>
              <th className="px-2.5 py-3 text-right">Hard Cap</th>
              <th className="px-2.5 py-3 text-center">Branch SLA</th>
              <th className="px-2.5 py-3 text-center">TA SLA</th>
              <th className="px-2.5 py-3">Online PIN</th>
              <th className="py-3 pl-2.5 pr-4 text-right">Action</th>
            </tr>
          }
        >
          {rules.map((rule) => {
            const draft = getDraft(rule);
            const isDirty = Boolean(drafts[rule.id]) && isRuleDraftDirty(rule, draft);

            return (
              <ApprovalRuleRow
                key={rule.id}
                rule={rule}
                draft={draft}
                isDirty={isDirty}
                isPending={isPending}
                onChange={(patch) => updateDraft(rule, patch)}
                onSave={() => handleRuleSave(rule)}
              />
            );
          })}
        </ErpTableShell>
      </div>
    </ErpFormSectionCard>
  );
}
