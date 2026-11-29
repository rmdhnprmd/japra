"use client";

import type { ApprovalItemDto } from "@japra/api-contract";
import { Lock } from "lucide-react";
import { ErpButton, ErpCheckbox } from "@/components/erp/shared/ErpFormPrimitives";
import { ErpStatusBadge, type ErpStatusBadgeTone } from "@/components/erp/shared/ErpStatusBadge";
import { ErpStatusBox } from "@/components/erp/shared/ErpStatusBox";
import { ErpTableShell } from "@/components/erp/shared/ErpTableShell";
import { formatDateTimeId, formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";

interface ApprovalsTableProps {
  items: ApprovalItemDto[];
  loading: boolean;
  hasData: boolean;
  selectedIds: Record<string, boolean>;
  onToggleSelect: (id: string, checked: boolean) => void;
  onInspect: (item: ApprovalItemDto) => void;
}

const APPROVAL_STATUS_TONE: Record<string, ErpStatusBadgeTone> = {
  APPROVED: "mint",
  REJECTED: "danger",
  ESCALATED: "peach",
};

export function ApprovalsTable({
  items,
  loading,
  hasData,
  selectedIds,
  onToggleSelect,
  onInspect,
}: ApprovalsTableProps) {
  if (loading || !hasData) {
    return <ErpStatusBox message="Loading approval queue from Primary DB..." />;
  }

  return (
    <ErpTableShell
      isEmpty={items.length === 0}
      emptyMessage="This queue is clear — no documents awaiting review."
      minWidthClassName="min-w-[820px] border-collapse"
      head={
        <tr className="tracking-wider">
          <th className="w-10 px-3 py-3 text-center">Bulk</th>
          <th className="px-3 py-3">Document &amp; Branch</th>
          <th className="px-3 py-3">Submitter</th>
          <th className="px-3 py-3 text-right">Amount</th>
          <th className="px-3 py-3">Status &amp; Rule</th>
          <th className="px-3 py-3">Age / SLA</th>
          <th className="px-3 py-3 text-right">Details</th>
        </tr>
      }
    >
      {items.map((item) => (
        <ApprovalTableRow
          key={item.id}
          item={item}
          selected={Boolean(selectedIds[item.id])}
          onToggleSelect={(checked) => onToggleSelect(item.id, checked)}
          onInspect={() => onInspect(item)}
        />
      ))}
    </ErpTableShell>
  );
}

interface ApprovalTableRowProps {
  item: ApprovalItemDto;
  selected: boolean;
  onToggleSelect: (checked: boolean) => void;
  onInspect: () => void;
}

function ApprovalTableRow({
  item,
  selected,
  onToggleSelect,
  onInspect,
}: ApprovalTableRowProps) {
  return (
    <tr className="hover:bg-surface-2/60">
      <td className="px-3 py-3 text-center">
        {item.bulk_eligible ? (
          <ErpCheckbox
            checked={selected}
            onChange={(e) => onToggleSelect(e.target.checked)}
            aria-label={`Select ${item.subject_reference ?? formatEnumLabel(item.subject_type)}`}
          />
        ) : (
          <span title={item.bulk_ineligible_reason ?? "Requires individual review"}>
            <Lock className="mx-auto size-3.5 text-muted" aria-hidden />
          </span>
        )}
      </td>
      <td className="px-3 py-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-mono font-semibold text-ink">
            {item.subject_reference ?? formatEnumLabel(item.subject_type)}
          </span>
          <ErpStatusBadge
            tone="surface"
            shape="rounded"
            className="border-transparent px-1.5 font-normal text-muted"
          >
            {item.branch_code ?? "HQ"}
          </ErpStatusBadge>
          <ErpStatusBadge
            tone="surface"
            shape="rounded"
            className="border-transparent px-1.5 font-normal text-muted"
          >
            Tier {item.tier_level}
          </ErpStatusBadge>
        </div>
        <p className="mt-0.5 line-clamp-1 text-[11.5px] text-muted">{item.subject_summary}</p>
      </td>
      <td className="px-3 py-3">
        <p className="font-medium text-ink">{item.maker_name}</p>
        {item.resubmit_count > 0 ? (
          <p className="font-mono text-[10px] text-warning">Resubmit #{item.resubmit_count}</p>
        ) : null}
      </td>
      <td className="px-3 py-3 text-right font-mono font-semibold text-ink">
        {formatIdr(item.amount)}
      </td>
      <td className="px-3 py-3">
        <div className="flex flex-col gap-1">
          <ErpStatusBadge
            tone={APPROVAL_STATUS_TONE[item.status] ?? "surface"}
            className="w-fit px-2"
          >
            {formatEnumLabel(item.status)}
          </ErpStatusBadge>
          {item.rule_code ? (
            <span className="text-[10.5px] text-muted">{formatEnumLabel(item.rule_code)}</span>
          ) : null}
        </div>
      </td>
      <td className="px-3 py-3 font-mono text-[11px]">
        <p className={item.is_overdue ? "font-semibold text-danger" : "text-ink"}>
          {item.is_overdue ? "Overdue" : "On-time"} · {item.cumulative_age_hours}h
        </p>
        <p className="text-[10.5px] text-muted">SLA: {formatDateTimeId(item.sla_due_at)}</p>
      </td>
      <td className="px-3 py-3 text-right">
        <ErpButton
          variant="secondary"
          size="sm"
          onClick={onInspect}
          className="min-h-8 border-line bg-surface-2 font-semibold"
        >
          Review
        </ErpButton>
      </td>
    </tr>
  );
}
