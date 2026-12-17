"use client";

import type { ControlsApprovalRuleDto } from "@japra/api-contract";
import { ErpButton, ErpPinInput } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { formatIdr } from "@/lib/workspace/formatters";
import { RuleLimitCell, RuleSlaCell } from "./ApprovalRuleCells";
import { formatTransactionLabel, type RuleDraft } from "./approvalRuleDraftUtils";

export { buildDefaultRuleDraft, isRuleDraftDirty, type RuleDraft } from "./approvalRuleDraftUtils";

interface ApprovalRuleRowProps {
  rule: ControlsApprovalRuleDto;
  draft: RuleDraft;
  isDirty?: boolean;
  isPending: boolean;
  onChange: (patch: Partial<RuleDraft>) => void;
  onSave: () => void;
}

export function ApprovalRuleRow({
  rule,
  draft,
  isDirty = false,
  isPending,
  onChange,
  onSave,
}: ApprovalRuleRowProps) {
  const label = formatTransactionLabel(rule.transaction_type);

  return (
    <tr className={`align-middle transition-colors hover:bg-surface-2/45 ${isDirty ? "bg-accent/[0.03]" : ""}`}>
      <td className="py-3.5 pl-4 pr-2.5">
        <div className="flex items-center gap-2">
          <p className="text-[13px] font-semibold text-ink">{label}</p>
          {isDirty ? (
            <span
              className="size-1.5 shrink-0 rounded-full bg-accent"
              title="Unsaved changes"
              aria-label="Unsaved changes"
            />
          ) : null}
        </div>
        <p className="mt-0.5 text-[11px] tabular-nums text-muted">
          Current: {formatIdr(rule.manager_limit)} / {formatIdr(rule.hard_cap)}
        </p>
        {rule.scope_summary ? (
          <p className="mt-0.5 max-w-[260px] text-[10.5px] leading-snug text-muted/85">
            {rule.scope_summary}
          </p>
        ) : null}
      </td>
      <RuleLimitCell
        ariaLabel={`${label} Manager Limit IDR`}
        value={draft.managerLimit}
        onChange={(value) => onChange({ managerLimit: value })}
      />
      <RuleLimitCell
        ariaLabel={`${label} Hard Cap IDR`}
        value={draft.hardCap}
        onChange={(value) => onChange({ hardCap: value })}
      />
      <RuleSlaCell
        ariaLabel={`${label} Branch SLA business days`}
        value={draft.branchSla}
        onChange={(value) => onChange({ branchSla: value })}
      />
      <RuleSlaCell
        ariaLabel={`${label} TA SLA business days`}
        value={draft.taSla}
        onChange={(value) => onChange({ taSla: value })}
      />
      <td className="px-2.5 py-3.5">
        <ErpPinInput
          noMargin
          aria-label={`${label} Online PIN`}
          placeholder="PIN if raised"
          value={draft.onlinePin}
          onValueChange={(onlinePin) => onChange({ onlinePin })}
          containerClassName="w-[136px]"
          className="h-9 bg-surface px-2.5 placeholder:text-muted/75 focus:ring-2 focus:ring-accent/15"
        />
      </td>
      <td className="py-3.5 pl-2.5 pr-4 text-right">
        <ErpButton
          variant={isDirty ? "primary" : "secondary"}
          size="sm"
          disabled={isPending}
          onClick={onSave}
          className="h-9 px-3.5 font-semibold"
        >
          Save
        </ErpButton>
      </td>
    </tr>
  );
}
