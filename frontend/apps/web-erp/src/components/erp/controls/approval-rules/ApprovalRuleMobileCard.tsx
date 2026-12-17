"use client";

import type { ControlsApprovalRuleDto } from "@japra/api-contract";
import { ErpButton, ErpPinInput } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { cn } from "@/lib/utils";
import { formatIdr } from "@/lib/workspace/formatters";
import { RuleLimitInput, RuleSlaInput } from "./ApprovalRuleCells";
import { formatTransactionLabel, type RuleDraft } from "./approvalRuleDraftUtils";

interface ApprovalRuleMobileCardProps {
  rule: ControlsApprovalRuleDto;
  draft: RuleDraft;
  isDirty?: boolean;
  isPending: boolean;
  onChange: (patch: Partial<RuleDraft>) => void;
  onSave: () => void;
}

export function ApprovalRuleMobileCard({
  rule,
  draft,
  isDirty = false,
  isPending,
  onChange,
  onSave,
}: ApprovalRuleMobileCardProps) {
  const label = formatTransactionLabel(rule.transaction_type);

  return (
    <article
      className={cn(
        "space-y-3 rounded-xl border p-4 transition-colors",
        isDirty
          ? "border-accent/45 bg-accent/[0.04]"
          : "border-line bg-surface-2/30",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="truncate text-[13.5px] font-semibold text-ink">{label}</h3>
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
            <p className="mt-0.5 text-[10.5px] leading-snug text-muted/85">
              {rule.scope_summary}
            </p>
          ) : null}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <div className="space-y-1">
          <span className="block text-[10.5px] font-semibold uppercase tracking-[0.06em] text-muted">
            Manager Limit
          </span>
          <RuleLimitInput
            ariaLabel={`${label} Manager Limit IDR`}
            value={draft.managerLimit}
            onChange={(value) => onChange({ managerLimit: value })}
            containerClassName="w-full gap-1.5"
          />
        </div>

        <div className="space-y-1">
          <span className="block text-[10.5px] font-semibold uppercase tracking-[0.06em] text-muted">
            Hard Cap
          </span>
          <RuleLimitInput
            ariaLabel={`${label} Hard Cap IDR`}
            value={draft.hardCap}
            onChange={(value) => onChange({ hardCap: value })}
            containerClassName="w-full gap-1.5"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div className="space-y-1">
          <span className="block text-[10.5px] font-semibold uppercase tracking-[0.06em] text-muted">
            Branch SLA
          </span>
          <RuleSlaInput
            ariaLabel={`${label} Branch SLA business days`}
            value={draft.branchSla}
            onChange={(value) => onChange({ branchSla: value })}
            containerClassName="w-full gap-1"
          />
        </div>

        <div className="space-y-1">
          <span className="block text-[10.5px] font-semibold uppercase tracking-[0.06em] text-muted">
            TA SLA
          </span>
          <RuleSlaInput
            ariaLabel={`${label} TA SLA business days`}
            value={draft.taSla}
            onChange={(value) => onChange({ taSla: value })}
            containerClassName="w-full gap-1"
          />
        </div>
      </div>

      <div className="flex items-end gap-2.5 pt-0.5">
        <div className="min-w-0 flex-1 space-y-1">
          <span className="block text-[10.5px] font-semibold uppercase tracking-[0.06em] text-muted">
            Online PIN
          </span>
          <ErpPinInput
            noMargin
            aria-label={`${label} Online PIN`}
            placeholder="PIN if raised"
            value={draft.onlinePin}
            onValueChange={(onlinePin) => onChange({ onlinePin })}
            className="h-9 w-full bg-surface px-2.5 placeholder:text-muted/75 focus:ring-2 focus:ring-accent/15"
          />
        </div>

        <ErpButton
          variant={isDirty ? "primary" : "secondary"}
          size="sm"
          disabled={isPending}
          onClick={onSave}
          className="h-9 shrink-0 px-4 font-semibold"
        >
          Save
        </ErpButton>
      </div>
    </article>
  );
}
