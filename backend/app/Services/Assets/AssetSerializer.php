<?php

declare(strict_types=1);

namespace App\Services\Assets;

use App\Models\AssetDepreciationLine;
use App\Models\AssetDepreciationRun;
use App\Models\AssetDisposal;
use App\Models\AssetMaintenanceSchedule;
use App\Models\AssetMaintenanceTicket;
use App\Models\FixedAsset;
use App\Services\Shared\Documents\DocumentSlaBuilder;

/**
 * Serializes Asset & Maintenance entities into consistent API payloads.
 */
final class AssetSerializer
{
    public function __construct(
        private readonly ?DocumentSlaBuilder $slaBuilder = null,
    ) {}

    /**
     * @return array<string, mixed>
     */
    public function serializeAsset(FixedAsset $asset): array
    {
        $cost = (float) $asset->acquisition_cost;
        $salvage = (float) $asset->salvage_value;
        $months = max(1, (int) $asset->useful_life_months);
        $nbv = (float) $asset->net_book_value;
        $monthlyDep = match ($asset->depreciation_method) {
            'DECLINING_BALANCE' => round(min(max(0.0, $nbv - $salvage), $nbv * (2.0 / $months)), 4),
            'UNITS_OF_PRODUCTION' => 0.0,
            default => round(max(0.0, $cost - $salvage) / $months, 4),
        };

        return [
            'id' => $asset->id,
            'branch_id' => $asset->branch_id,
            'branch_code' => $asset->relationLoaded('branch') ? $asset->branch?->code : null,
            'branch_name' => $asset->relationLoaded('branch') ? $asset->branch?->name : null,
            'asset_code' => $asset->asset_code,
            'asset_tag' => $asset->asset_tag,
            'name' => $asset->name,
            'category' => $asset->category,
            'location_label' => $asset->location_label,
            'serial_number' => $asset->serial_number,
            'acquisition_date' => $asset->acquisition_date?->toDateString(),
            'in_service_date' => $asset->in_service_date?->toDateString(),
            'acquisition_cost' => round($cost, 4),
            'salvage_value' => round($salvage, 4),
            'useful_life_months' => $months,
            'depreciation_method' => $asset->depreciation_method,
            'total_units' => $asset->total_units !== null ? round((float) $asset->total_units, 4) : null,
            'units_produced_total' => round((float) ($asset->units_produced_total ?? 0), 4),
            'fiscal_group' => $asset->fiscal_group,
            'fiscal_depreciation_method' => $asset->fiscal_depreciation_method,
            'fiscal_useful_life_years' => $asset->fiscal_useful_life_years !== null ? (int) $asset->fiscal_useful_life_years : null,
            'fiscal_rate' => $asset->fiscal_rate !== null ? round((float) $asset->fiscal_rate, 4) : null,
            'fiscal_accumulated_depreciation' => round((float) ($asset->fiscal_accumulated_depreciation ?? 0), 4),
            'fiscal_net_book_value' => $asset->fiscal_net_book_value !== null ? round((float) $asset->fiscal_net_book_value, 4) : null,
            'monthly_depreciation_estimate' => $monthlyDep,
            'accumulated_depreciation' => round((float) $asset->accumulated_depreciation, 4),
            'net_book_value' => round($nbv, 4),
            'last_depreciated_period' => $asset->last_depreciated_period,
            'status' => $asset->status,
            'supplier_id' => $asset->supplier_id,
            'supplier_name' => $asset->relationLoaded('supplier') ? $asset->supplier?->name : null,
            'supplier_bill_id' => $asset->supplier_bill_id,
            'supplier_bill_line_id' => $asset->supplier_bill_line_id,
            'purchase_order_id' => $asset->purchase_order_id,
            'acquisition_journal_entry_id' => $asset->acquisition_journal_entry_id,
            'notes' => $asset->notes,
            'created_by' => $asset->created_by,
            'creator_name' => $asset->relationLoaded('creator') ? $asset->creator?->full_name : null,
            'verified_by' => $asset->verified_by,
            'verifier_name' => $asset->relationLoaded('verifier') ? $asset->verifier?->full_name : null,
            'verified_at' => $asset->verified_at?->toIso8601String(),
            'disposed_at' => $asset->disposed_at?->toIso8601String(),
            'created_at' => $asset->created_at?->toIso8601String(),
            'updated_at' => $asset->updated_at?->toIso8601String(),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function serializeSchedule(AssetMaintenanceSchedule $schedule): array
    {
        $isOverdue = $schedule->status === 'ACTIVE'
            && $schedule->next_due_date !== null
            && $schedule->next_due_date->lt(now()->startOfDay());

        return [
            'id' => $schedule->id,
            'branch_id' => $schedule->branch_id,
            'branch_name' => $schedule->relationLoaded('branch') ? $schedule->branch?->name : null,
            'asset_id' => $schedule->asset_id,
            'asset_code' => $schedule->relationLoaded('asset') ? $schedule->asset?->asset_code : null,
            'asset_name' => $schedule->relationLoaded('asset') ? $schedule->asset?->name : null,
            'asset_tag' => $schedule->relationLoaded('asset') ? $schedule->asset?->asset_tag : null,
            'schedule_code' => $schedule->schedule_code,
            'title' => $schedule->title,
            'maintenance_type' => $schedule->maintenance_type,
            'interval_days' => (int) $schedule->interval_days,
            'next_due_date' => $schedule->next_due_date?->toDateString(),
            'last_performed_date' => $schedule->last_performed_date?->toDateString(),
            'estimated_cost' => round((float) $schedule->estimated_cost, 4),
            'vendor_name' => $schedule->vendor_name,
            'status' => $schedule->status,
            'is_overdue' => $isOverdue,
            'notes' => $schedule->notes,
            'created_by' => $schedule->created_by,
            'creator_name' => $schedule->relationLoaded('creator') ? $schedule->creator?->full_name : null,
            'created_at' => $schedule->created_at?->toIso8601String(),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function serializeTicket(AssetMaintenanceTicket $ticket): array
    {
        $approval = $ticket->relationLoaded('approvalItem') ? $ticket->approvalItem : null;

        return [
            'id' => $ticket->id,
            'branch_id' => $ticket->branch_id,
            'branch_name' => $ticket->relationLoaded('branch') ? $ticket->branch?->name : null,
            'asset_id' => $ticket->asset_id,
            'asset_code' => $ticket->relationLoaded('asset') ? $ticket->asset?->asset_code : null,
            'asset_name' => $ticket->relationLoaded('asset') ? $ticket->asset?->name : null,
            'asset_tag' => $ticket->relationLoaded('asset') ? $ticket->asset?->asset_tag : null,
            'schedule_id' => $ticket->schedule_id,
            'ticket_number' => $ticket->ticket_number,
            'title' => $ticket->title,
            'issue_description' => $ticket->issue_description,
            'maintenance_type' => $ticket->maintenance_type,
            'scheduled_date' => $ticket->scheduled_date?->toDateString(),
            'completed_date' => $ticket->completed_date?->toDateString(),
            'vendor_name' => $ticket->vendor_name,
            'estimated_cost' => round((float) $ticket->estimated_cost, 4),
            'actual_cost' => round((float) $ticket->actual_cost, 4),
            'settlement_coa_code' => $ticket->settlement_coa_code,
            'status' => $ticket->status,
            'approval_item_id' => $ticket->approval_item_id,
            'approval_status' => $approval?->status,
            'approval_tier_level' => $approval !== null ? (int) $approval->tier_level : null,
            'approval_rule_code' => $approval?->rule_code,
            'approval_sla' => $approval !== null ? ($this->slaBuilder ?? new DocumentSlaBuilder)->fromApprovalItem($approval) : null,
            'journal_entry_id' => $ticket->journal_entry_id,
            'journal_number' => $ticket->relationLoaded('journalEntry') ? $ticket->journalEntry?->journal_number : null,
            'created_by' => $ticket->created_by,
            'creator_name' => $ticket->relationLoaded('creator') ? $ticket->creator?->full_name : null,
            'approved_by' => $ticket->approved_by,
            'approver_name' => $ticket->relationLoaded('approver') ? $ticket->approver?->full_name : null,
            'approved_at' => $ticket->approved_at?->toIso8601String(),
            'completed_by' => $ticket->completed_by,
            'completer_name' => $ticket->relationLoaded('completer') ? $ticket->completer?->full_name : null,
            'completed_at' => $ticket->completed_at?->toIso8601String(),
            'notes' => $ticket->notes,
            'created_at' => $ticket->created_at?->toIso8601String(),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function serializeDepreciationRun(AssetDepreciationRun $run): array
    {
        $approval = $run->relationLoaded('approvalItem') ? $run->approvalItem : null;

        return [
            'id' => $run->id,
            'branch_id' => $run->branch_id,
            'branch_name' => $run->relationLoaded('branch') ? $run->branch?->name : null,
            'run_number' => $run->run_number,
            'period_year_month' => $run->period_year_month,
            'posting_date' => $run->posting_date?->toDateString(),
            'asset_count' => (int) $run->asset_count,
            'total_depreciation_amount' => round((float) $run->total_depreciation_amount, 4),
            'status' => $run->status,
            'journal_entry_id' => $run->journal_entry_id,
            'journal_number' => $run->relationLoaded('journalEntry') ? $run->journalEntry?->journal_number : null,
            'approval_item_id' => $run->approval_item_id,
            'approval_status' => $approval?->status,
            'approval_tier_level' => $approval !== null ? (int) $approval->tier_level : null,
            'approval_rule_code' => $approval?->rule_code,
            'approval_sla' => $approval !== null ? ($this->slaBuilder ?? new DocumentSlaBuilder)->fromApprovalItem($approval) : null,
            'created_by' => $run->created_by,
            'creator_name' => $run->relationLoaded('creator') ? $run->creator?->full_name : null,
            'verified_by' => $run->verified_by,
            'verifier_name' => $run->relationLoaded('verifier') ? $run->verifier?->full_name : null,
            'verified_at' => $run->verified_at?->toIso8601String(),
            'notes' => $run->notes,
            'lines' => $run->relationLoaded('lines')
                ? $run->lines->map(fn (AssetDepreciationLine $line): array => $this->serializeDepreciationLine($line))->values()->all()
                : [],
            'created_at' => $run->created_at?->toIso8601String(),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function serializeDepreciationLine(AssetDepreciationLine $line): array
    {
        return [
            'id' => $line->id,
            'run_id' => $line->run_id,
            'asset_id' => $line->asset_id,
            'asset_code' => $line->relationLoaded('asset') ? $line->asset?->asset_code : null,
            'asset_name' => $line->relationLoaded('asset') ? $line->asset?->name : null,
            'asset_tag' => $line->relationLoaded('asset') ? $line->asset?->asset_tag : null,
            'period_year_month' => $line->period_year_month,
            'units_produced' => $line->units_produced !== null ? round((float) $line->units_produced, 4) : null,
            'opening_accumulated_depreciation' => round((float) $line->opening_accumulated_depreciation, 4),
            'depreciation_amount' => round((float) $line->depreciation_amount, 4),
            'closing_accumulated_depreciation' => round((float) $line->closing_accumulated_depreciation, 4),
            'closing_net_book_value' => round((float) $line->closing_net_book_value, 4),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function serializeDisposal(AssetDisposal $disposal): array
    {
        $approval = $disposal->relationLoaded('approvalItem') ? $disposal->approvalItem : null;

        return [
            'id' => $disposal->id,
            'branch_id' => $disposal->branch_id,
            'branch_name' => $disposal->relationLoaded('branch') ? $disposal->branch?->name : null,
            'asset_id' => $disposal->asset_id,
            'asset_code' => $disposal->relationLoaded('asset') ? $disposal->asset?->asset_code : null,
            'asset_name' => $disposal->relationLoaded('asset') ? $disposal->asset?->name : null,
            'asset_tag' => $disposal->relationLoaded('asset') ? $disposal->asset?->asset_tag : null,
            'disposal_number' => $disposal->disposal_number,
            'disposal_reason' => $disposal->disposal_reason,
            'disposal_date' => $disposal->disposal_date?->toDateString(),
            'disposal_proceeds' => round((float) $disposal->disposal_proceeds, 4),
            'settlement_coa_code' => $disposal->settlement_coa_code,
            'acquisition_cost_snapshot' => round((float) $disposal->acquisition_cost_snapshot, 4),
            'accumulated_depreciation_snapshot' => round((float) $disposal->accumulated_depreciation_snapshot, 4),
            'book_value_at_disposal' => round((float) $disposal->book_value_at_disposal, 4),
            'gain_loss_amount' => round((float) $disposal->gain_loss_amount, 4),
            'status' => $disposal->status,
            'notes' => $disposal->notes,
            'verification_notes' => $disposal->verification_notes,
            'decision_notes' => $disposal->decision_notes,
            'requested_by' => $disposal->requested_by,
            'requester_name' => $disposal->relationLoaded('requester') ? $disposal->requester?->full_name : null,
            'verified_by' => $disposal->verified_by,
            'verifier_name' => $disposal->relationLoaded('verifier') ? $disposal->verifier?->full_name : null,
            'verified_at' => $disposal->verified_at?->toIso8601String(),
            'approval_item_id' => $disposal->approval_item_id,
            'approval_status' => $approval?->status,
            'approval_tier_level' => $approval !== null ? (int) $approval->tier_level : null,
            'approval_rule_code' => $approval?->rule_code,
            'approval_sla' => $approval !== null ? ($this->slaBuilder ?? new DocumentSlaBuilder)->fromApprovalItem($approval) : null,
            'approved_by' => $disposal->approved_by,
            'approver_name' => $disposal->relationLoaded('approver') ? $disposal->approver?->full_name : null,
            'approved_at' => $disposal->approved_at?->toIso8601String(),
            'journal_entry_id' => $disposal->journal_entry_id,
            'journal_number' => $disposal->relationLoaded('journalEntry') ? $disposal->journalEntry?->journal_number : null,
            'created_at' => $disposal->created_at?->toIso8601String(),
        ];
    }
}
