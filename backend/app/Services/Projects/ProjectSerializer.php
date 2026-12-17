<?php

declare(strict_types=1);

namespace App\Services\Projects;

use App\Models\Project;
use App\Models\ProjectMember;
use App\Models\ProjectMilestone;
use App\Models\ProjectTimesheet;
use App\Models\ProjectTimesheetEntry;
use App\Services\Shared\Documents\DocumentSlaBuilder;

/**
 * Consistent JSON serializers for Projects & Timesheets entities.
 */
final class ProjectSerializer
{
    public function __construct(
        private readonly ?DocumentSlaBuilder $slaBuilder = null,
    ) {}

    /**
     * @return array<string, mixed>
     */
    public function serializeProjectSummary(Project $project, array $metrics = []): array
    {
        return [
            'id' => $project->id,
            'branch_id' => $project->branch_id,
            'branch_code' => $project->branch?->code,
            'branch_name' => $project->branch?->name,
            'customer_id' => $project->customer_id,
            'customer_code' => $project->customer?->code,
            'customer_name' => $project->customer?->name,
            'sales_order_id' => $project->sales_order_id,
            'so_number' => $project->salesOrder?->so_number,
            'project_code' => $project->project_code,
            'name' => $project->name,
            'contract_reference' => $project->contract_reference,
            'description' => $project->description,
            'budget_hours' => (float) $project->budget_hours,
            'cost_budget_amount' => (float) ($project->cost_budget_amount ?? 0),
            'contract_value' => (float) $project->contract_value,
            'default_hourly_rate' => (float) $project->default_hourly_rate,
            'start_date' => $project->start_date?->toDateString(),
            'due_date' => $project->due_date?->toDateString(),
            'status' => $project->status,
            'created_by' => $project->created_by,
            'creator_name' => $project->creator?->full_name,
            'closed_at' => $project->closed_at?->toIso8601String(),
            'created_at' => $project->created_at?->toIso8601String(),
            'updated_at' => $project->updated_at?->toIso8601String(),
            'milestones_count' => $metrics['milestones_count'] ?? 0,
            'avg_milestone_progress_pct' => $metrics['avg_milestone_progress_pct'] ?? 0,
            'logged_hours' => $metrics['logged_hours'] ?? 0.0,
            'approved_hours' => $metrics['approved_hours'] ?? 0.0,
            'billable_hours' => $metrics['billable_hours'] ?? 0.0,
            'members_count' => $metrics['members_count'] ?? 0,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function serializeMember(ProjectMember $member): array
    {
        return [
            'id' => $member->id,
            'project_id' => $member->project_id,
            'user_id' => $member->user_id,
            'full_name' => $member->user?->full_name ?? 'Member',
            'email' => $member->user?->email,
            'role_label' => $member->role_label,
            'hourly_billing_rate' => $member->hourly_billing_rate !== null ? (float) $member->hourly_billing_rate : null,
            'cost_rate_per_hour' => $member->cost_rate_per_hour !== null ? (float) $member->cost_rate_per_hour : null,
            'created_at' => $member->created_at?->toIso8601String(),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function serializeMilestone(ProjectMilestone $milestone): array
    {
        return [
            'id' => $milestone->id,
            'branch_id' => $milestone->branch_id,
            'project_id' => $milestone->project_id,
            'milestone_code' => $milestone->milestone_code,
            'title' => $milestone->title,
            'description' => $milestone->description,
            'sequence_no' => (int) $milestone->sequence_no,
            'due_date' => $milestone->due_date?->toDateString(),
            'progress_pct' => (int) $milestone->progress_pct,
            'billing_amount' => (float) $milestone->billing_amount,
            'status' => $milestone->status,
            'deliverable_file_path' => $milestone->deliverable_file_path,
            'deliverable_metadata' => $milestone->deliverable_metadata,
            'deliverable_uploaded_by_name' => $milestone->deliverableUploader?->full_name,
            'deliverable_uploaded_at' => $milestone->deliverable_uploaded_at?->toIso8601String(),
            'billing_date' => $milestone->billing_date?->toDateString(),
            'billing_requested_by' => $milestone->billing_requested_by,
            'billing_requested_by_name' => $milestone->billingRequester?->full_name,
            'billing_requested_at' => $milestone->billing_requested_at?->toIso8601String(),
            'approval_item_id' => $milestone->approval_item_id,
            'approval_status' => $milestone->approvalItem?->status,
            'approval_tier_level' => $milestone->approvalItem?->tier_level,
            'approval_rule_code' => $milestone->approvalItem?->rule_code,
            'approval_sla' => $milestone->relationLoaded('approvalItem') && $milestone->approvalItem !== null
                ? ($this->slaBuilder ?? new DocumentSlaBuilder)->fromApprovalItem($milestone->approvalItem)
                : null,
            'approved_by_name' => $milestone->approver?->full_name,
            'approved_at' => $milestone->approved_at?->toIso8601String(),
            'sales_invoice_id' => $milestone->sales_invoice_id,
            'invoice_number' => $milestone->salesInvoice?->invoice_number,
            'invoice_status' => $milestone->salesInvoice?->status,
            'invoiced_by_name' => $milestone->invoicer?->full_name,
            'invoiced_at' => $milestone->invoiced_at?->toIso8601String(),
            'created_at' => $milestone->created_at?->toIso8601String(),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function serializeTimesheet(ProjectTimesheet $timesheet): array
    {
        return [
            'id' => $timesheet->id,
            'branch_id' => $timesheet->branch_id,
            'branch_name' => $timesheet->branch?->name,
            'project_id' => $timesheet->project_id,
            'project_code' => $timesheet->project?->project_code,
            'project_name' => $timesheet->project?->name,
            'user_id' => $timesheet->user_id,
            'worker_name' => $timesheet->worker?->full_name ?? 'Staff',
            'timesheet_number' => $timesheet->timesheet_number,
            'period_start' => $timesheet->period_start?->toDateString(),
            'period_end' => $timesheet->period_end?->toDateString(),
            'total_hours' => (float) $timesheet->total_hours,
            'billable_hours' => (float) $timesheet->billable_hours,
            'non_billable_hours' => (float) $timesheet->non_billable_hours,
            'status' => $timesheet->status,
            'notes' => $timesheet->notes,
            'decision_notes' => $timesheet->decision_notes,
            'created_by' => $timesheet->created_by,
            'submitted_by' => $timesheet->submitted_by,
            'submitted_by_name' => $timesheet->submitter?->full_name,
            'submitted_at' => $timesheet->submitted_at?->toIso8601String(),
            'approved_by' => $timesheet->approved_by,
            'approved_by_name' => $timesheet->approver?->full_name,
            'approved_at' => $timesheet->approved_at?->toIso8601String(),
            'approval_item_id' => $timesheet->approval_item_id,
            'approval_status' => $timesheet->approvalItem?->status,
            'approval_tier_level' => $timesheet->approvalItem?->tier_level,
            'approval_rule_code' => $timesheet->approvalItem?->rule_code,
            'approval_sla' => $timesheet->relationLoaded('approvalItem') && $timesheet->approvalItem !== null
                ? ($this->slaBuilder ?? new DocumentSlaBuilder)->fromApprovalItem($timesheet->approvalItem)
                : null,
            'sales_invoice_id' => $timesheet->sales_invoice_id,
            'entries' => $timesheet->relationLoaded('entries')
                ? $timesheet->entries->map(fn (ProjectTimesheetEntry $e): array => $this->serializeEntry($e))->values()->all()
                : [],
            'created_at' => $timesheet->created_at?->toIso8601String(),
            'updated_at' => $timesheet->updated_at?->toIso8601String(),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function serializeEntry(ProjectTimesheetEntry $entry): array
    {
        return [
            'id' => $entry->id,
            'timesheet_id' => $entry->timesheet_id,
            'project_id' => $entry->project_id,
            'milestone_id' => $entry->milestone_id,
            'milestone_code' => $entry->milestone?->milestone_code,
            'milestone_title' => $entry->milestone?->title,
            'work_date' => $entry->work_date?->toDateString(),
            'task_title' => $entry->task_title,
            'activity_notes' => $entry->activity_notes,
            'hours' => (float) $entry->hours,
            'is_billable' => (bool) $entry->is_billable,
            'hourly_rate' => (float) $entry->hourly_rate,
            'billable_amount' => $entry->is_billable ? round((float) $entry->hours * (float) $entry->hourly_rate, 2) : 0.0,
            'status' => $entry->status,
            'sales_invoice_id' => $entry->sales_invoice_id,
        ];
    }
}
