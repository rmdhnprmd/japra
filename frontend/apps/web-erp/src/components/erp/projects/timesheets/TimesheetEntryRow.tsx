"use client";

import type { ProjectMilestoneDto } from "@japra/api-contract";
import { Trash2 } from "lucide-react";
import {
  ErpButton,
  ErpCheckboxField,
  ErpFormField,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import type { TimesheetEntryInput } from "@/lib/workspace/client/projectTimesheetsClient";

interface TimesheetEntryRowProps {
  row: TimesheetEntryInput;
  milestones: ProjectMilestoneDto[];
  disabled: boolean;
  onPatch: (patch: Partial<TimesheetEntryInput>) => void;
  onRemove: () => void;
}

export function TimesheetEntryRow({
  row,
  milestones,
  disabled,
  onPatch,
  onRemove,
}: TimesheetEntryRowProps) {
  return (
    <div className="grid gap-2 rounded-xl border border-line bg-surface-2/50 p-3 sm:grid-cols-12">
      <div className="sm:col-span-2">
        <ErpFormField label="Work Date" required>
          <ErpInput type="date" disabled={disabled} value={row.work_date} onChange={(e) => onPatch({ work_date: e.target.value })} />
        </ErpFormField>
      </div>
      <div className="sm:col-span-2">
        <ErpFormField label="Milestone">
          <ErpSelect disabled={disabled} value={row.milestone_id ?? ""} onChange={(e) => onPatch({ milestone_id: e.target.value || null })}>
            <option value="">General</option>
            {milestones.map((m) => (
              <option key={m.id} value={m.id}>{m.milestone_code}</option>
            ))}
          </ErpSelect>
        </ErpFormField>
      </div>
      <div className="sm:col-span-3">
        <ErpFormField label="Task Title" required>
          <ErpInput disabled={disabled} value={row.task_title} onChange={(e) => onPatch({ task_title: e.target.value })} placeholder="e.g. Data Migration Script" />
        </ErpFormField>
      </div>
      <div className="sm:col-span-1">
        <ErpFormField label="Hours" required>
          <ErpInput mono type="number" step="0.25" min="0.25" max="24" disabled={disabled} value={row.hours} onChange={(e) => onPatch({ hours: Number(e.target.value) })} />
        </ErpFormField>
      </div>
      <div className="flex flex-col justify-end sm:col-span-2">
        <ErpCheckboxField
          boxed
          disabled={disabled}
          checked={row.is_billable}
          onChange={(e) => onPatch({ is_billable: e.target.checked })}
          label={row.is_billable ? "Billable" : "Non-Billable"}
          labelClassName="h-9 cursor-pointer bg-surface px-2.5"
        />
      </div>
      <div className="flex items-end justify-end sm:col-span-2">
        <ErpButton type="button" size="xs" variant="ghost" disabled={disabled} onClick={onRemove}>
          <Trash2 className="size-3.5 text-danger-ink" aria-hidden /> Remove
        </ErpButton>
      </div>
      <div className="sm:col-span-12">
        <ErpFormField label="Mandatory Activity Notes" required>
          <ErpInput
            disabled={disabled}
            value={row.activity_notes}
            onChange={(e) => onPatch({ activity_notes: e.target.value })}
            placeholder="Describe concrete deliverable / task output completed during this time block..."
          />
        </ErpFormField>
      </div>
    </div>
  );
}
