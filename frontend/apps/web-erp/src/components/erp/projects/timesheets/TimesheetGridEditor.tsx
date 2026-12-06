"use client";

import type { ProjectMilestoneDto, ProjectSummaryDto } from "@japra/api-contract";
import { Plus, Save, Send } from "lucide-react";
import {
  ErpButton,
  ErpFormField,
  ErpFormSectionCard,
  ErpInput,
  ErpSelect,
  ErpTextarea,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import type { TimesheetEntryInput } from "@/lib/workspace/client/projectTimesheetsClient";
import { TimesheetEntryRow } from "./TimesheetEntryRow";
import type { DraftTimesheetFormState } from "./timesheetsDraftUtils";

interface TimesheetGridEditorProps {
  draft: DraftTimesheetFormState;
  projects: ProjectSummaryDto[];
  milestones: ProjectMilestoneDto[];
  dirty: boolean;
  readOnly: boolean;
  canManage: boolean;
  submitting: boolean;
  onUpdateDraft: (updater: (prev: DraftTimesheetFormState) => DraftTimesheetFormState) => void;
  onResetDraft: () => void;
  onSaveDraft: (andSubmit: boolean) => Promise<void>;
}

export function TimesheetGridEditor({
  draft,
  projects,
  milestones,
  dirty,
  readOnly,
  canManage,
  submitting,
  onUpdateDraft,
  onResetDraft,
  onSaveDraft,
}: TimesheetGridEditorProps) {
  const totalHours = draft.entries.reduce((acc, row) => acc + (Number(row.hours) || 0), 0);
  const billableHours = draft.entries.filter((r) => r.is_billable).reduce((acc, r) => acc + (Number(r.hours) || 0), 0);
  const nonBillableHours = Math.max(0, totalHours - billableHours);
  const disabled = readOnly || !canManage || submitting;

  const patchRow = (idx: number, patch: Partial<TimesheetEntryInput>) => {
    onUpdateDraft((p) => ({ ...p, entries: p.entries.map((row, i) => (i === idx ? { ...row, ...patch } : row)) }));
  };

  const addRow = () => {
    onUpdateDraft((p) => ({
      ...p,
      entries: [...p.entries, { milestone_id: null, work_date: p.periodStart, task_title: "", activity_notes: "", hours: 4, is_billable: true }],
    }));
  };

  const removeRow = (idx: number) => {
    onUpdateDraft((p) => ({ ...p, entries: p.entries.length > 1 ? p.entries.filter((_, i) => i !== idx) : p.entries }));
  };

  return (
    <ErpFormSectionCard
      title={draft.editingId ? "Edit Draft Timesheet" : "New Weekly / Daily Timesheet"}
      titleAs="h3"
      description="Log Billable vs Non-Billable hours with mandatory activity notes."
      descriptionClassName="text-xs"
      headerBorder={false}
      className="space-y-4 p-4"
      actions={
        dirty ? (
          <ErpStatusBadge tone="warning" mono={false} className="text-[11px]">
            Unsaved Draft Changes
          </ErpStatusBadge>
        ) : null
      }
    >

      <div className="grid gap-3 sm:grid-cols-4">
        <div className="sm:col-span-2">
          <ErpFormField label="Project" required>
            <ErpSelect
              disabled={disabled || Boolean(draft.editingId)}
              value={draft.projectId}
              onChange={(e) => onUpdateDraft((p) => ({ ...p, projectId: e.target.value }))}
            >
              <option value="">Select active project...</option>
              {projects.filter((p) => p.status !== "CLOSED").map((p) => (
                <option key={p.id} value={p.id}>{p.project_code} — {p.name}</option>
              ))}
            </ErpSelect>
          </ErpFormField>
        </div>
        <ErpFormField label="Period Start" required>
          <ErpInput type="date" disabled={disabled} value={draft.periodStart} onChange={(e) => onUpdateDraft((p) => ({ ...p, periodStart: e.target.value }))} />
        </ErpFormField>
        <ErpFormField label="Period End" required>
          <ErpInput type="date" disabled={disabled} value={draft.periodEnd} onChange={(e) => onUpdateDraft((p) => ({ ...p, periodEnd: e.target.value }))} />
        </ErpFormField>
      </div>

      <div className="space-y-2">
        {draft.entries.map((row, idx) => (
          <TimesheetEntryRow
            key={idx}
            row={row}
            milestones={milestones}
            disabled={disabled}
            onPatch={(patch) => patchRow(idx, patch)}
            onRemove={() => removeRow(idx)}
          />
        ))}
      </div>

      <ErpFormField label="Period Summary Notes (optional)">
        <ErpTextarea rows={2} disabled={disabled} value={draft.notes} onChange={(e) => onUpdateDraft((p) => ({ ...p, notes: e.target.value }))} />
      </ErpFormField>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <ErpButton type="button" size="xs" variant="secondary" disabled={disabled} onClick={addRow}>
            <Plus className="size-3.5" aria-hidden /> Add Entry Row
          </ErpButton>
          <span className="font-mono text-ink">
            Total: <strong>{totalHours.toFixed(2)}h</strong> ({billableHours.toFixed(2)}h billable · {nonBillableHours.toFixed(2)}h non-billable)
          </span>
        </div>
        {canManage && !readOnly ? (
          <div className="flex flex-wrap items-center gap-2">
            {draft.editingId || dirty ? (
              <ErpButton type="button" size="sm" variant="ghost" disabled={submitting} onClick={onResetDraft}>
                Discard / New
              </ErpButton>
            ) : null}
            <ErpButton type="button" size="sm" variant="secondary" disabled={disabled} onClick={() => void onSaveDraft(false)}>
              <Save className="size-3.5" aria-hidden /> Save Draft
            </ErpButton>
            <ErpButton type="button" size="sm" variant="cta" disabled={disabled} onClick={() => void onSaveDraft(true)}>
              <Send className="size-3.5" aria-hidden /> Submit Timesheet
            </ErpButton>
          </div>
        ) : null}
      </div>
    </ErpFormSectionCard>
  );
}
