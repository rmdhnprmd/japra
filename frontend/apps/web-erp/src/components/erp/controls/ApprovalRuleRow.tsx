"use client";

import type { ControlsApprovalRuleDto } from "@japra/api-contract";
import { formatIdr } from "@/lib/workspace/formatters";

export interface RuleDraft {
  managerLimit: string;
  hardCap: string;
  branchSla: string;
  taSla: string;
  onlinePin: string;
}

interface ApprovalRuleRowProps {
  rule: ControlsApprovalRuleDto;
  draft: RuleDraft;
  isPending: boolean;
  onChange: (patch: Partial<RuleDraft>) => void;
  onSave: () => void;
}

export function ApprovalRuleRow({
  rule,
  draft,
  isPending,
  onChange,
  onSave,
}: ApprovalRuleRowProps) {
  return (
    <tr className="align-middle">
      <td className="py-3 pr-3">
        <p className="font-mono text-xs font-semibold text-ink">{rule.transaction_type}</p>
        <p className="text-[11px] text-muted">
          Saat ini: {formatIdr(rule.manager_limit)} / {formatIdr(rule.hard_cap)}
        </p>
      </td>
      <td className="px-3 py-3">
        <input
          type="number"
          min={0}
          step={500000}
          value={draft.managerLimit}
          onChange={(e) => onChange({ managerLimit: e.target.value })}
          className="w-36 rounded-lg border border-line bg-surface-2 px-2.5 py-1.5 font-mono text-xs text-ink"
        />
      </td>
      <td className="px-3 py-3">
        <input
          type="number"
          min={0}
          step={1000000}
          value={draft.hardCap}
          onChange={(e) => onChange({ hardCap: e.target.value })}
          className="w-36 rounded-lg border border-line bg-surface-2 px-2.5 py-1.5 font-mono text-xs text-ink"
        />
      </td>
      <td className="px-3 py-3">
        <input
          type="number"
          min={1}
          max={14}
          value={draft.branchSla}
          onChange={(e) => onChange({ branchSla: e.target.value })}
          className="w-16 rounded-lg border border-line bg-surface-2 px-2.5 py-1.5 font-mono text-xs text-ink"
        />
      </td>
      <td className="px-3 py-3">
        <input
          type="number"
          min={1}
          max={14}
          value={draft.taSla}
          onChange={(e) => onChange({ taSla: e.target.value })}
          className="w-16 rounded-lg border border-line bg-surface-2 px-2.5 py-1.5 font-mono text-xs text-ink"
        />
      </td>
      <td className="px-3 py-3">
        <input
          type="password"
          inputMode="numeric"
          placeholder="PIN jika naik"
          value={draft.onlinePin}
          onChange={(e) => onChange({ onlinePin: e.target.value })}
          className="w-28 rounded-lg border border-line bg-surface-2 px-2.5 py-1.5 font-mono text-xs text-ink"
        />
      </td>
      <td className="py-3 pl-3 text-right">
        <button
          type="button"
          disabled={isPending}
          onClick={onSave}
          className="inline-flex min-h-8 items-center rounded-lg bg-accent px-3 text-xs font-semibold text-accent-ink hover:opacity-90 disabled:opacity-50"
        >
          Simpan
        </button>
      </td>
    </tr>
  );
}
