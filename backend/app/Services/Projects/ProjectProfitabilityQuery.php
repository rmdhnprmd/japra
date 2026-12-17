<?php

declare(strict_types=1);

namespace App\Services\Projects;

use App\Models\Project;
use Illuminate\Support\Facades\DB;

/**
 * Real-time Project P&L (Profitability) aggregator combining:
 * - Contract value & invoiced milestone / GL project revenue
 * - Approved timesheet internal labor cost (approved hours * member cost_rate_per_hour)
 * - Direct purchasing costs (PO committed vs SupplierBill posted)
 * - Manual GL journal expense lines tagged with project_id
 * - Monetary cost budget variance & project profit margin (%)
 */
final class ProjectProfitabilityQuery
{
    /**
     * @return array<string, mixed>
     */
    public function execute(Project $project): array
    {
        $tenantId = (string) $project->tenant_id;
        $projectId = (string) $project->id;

        // 1. Revenue: Contract Value, Invoiced Milestones, and Posted GL Revenue (tagged project_id)
        $invoicedMilestoneRevenue = round((float) DB::table('project_milestones')
            ->where('tenant_id', $tenantId)
            ->where('project_id', $projectId)
            ->where('status', 'INVOICED')
            ->sum('billing_amount'), 2);

        $glRevenue = round((float) DB::table('journal_entry_lines as jel')
            ->join('journal_entries as je', 'je.id', '=', 'jel.journal_entry_id')
            ->join('chart_of_accounts as coa', 'coa.id', '=', 'jel.coa_id')
            ->where('jel.tenant_id', $tenantId)
            ->where('je.tenant_id', $tenantId)
            ->where('jel.project_id', $projectId)
            ->where('je.status', 'POSTED')
            ->where('coa.account_type', 'REVENUE')
            ->selectRaw('COALESCE(SUM(jel.credit - jel.debit), 0) AS net_revenue')
            ->value('net_revenue'), 2);

        $recognizedRevenue = $glRevenue > 0.0 ? $glRevenue : $invoicedMilestoneRevenue;

        // 2. Internal Labor Cost from APPROVED / BILLED timesheet entries * project_members.cost_rate_per_hour
        $laborRows = DB::table('project_timesheet_entries as e')
            ->join('project_timesheets as ts', 'ts.id', '=', 'e.timesheet_id')
            ->join('users as u', 'u.id', '=', 'e.user_id')
            ->leftJoin('project_members as pm', static function ($join) use ($tenantId): void {
                $join->on('pm.project_id', '=', 'e.project_id')
                    ->on('pm.user_id', '=', 'e.user_id')
                    ->where('pm.tenant_id', '=', $tenantId);
            })
            ->where('e.tenant_id', $tenantId)
            ->where('ts.tenant_id', $tenantId)
            ->where('e.project_id', $projectId)
            ->whereIn('ts.status', ['APPROVED', 'BILLED'])
            ->whereIn('e.status', ['APPROVED', 'BILLED'])
            ->groupBy('e.user_id', 'u.full_name', 'pm.role_label', 'pm.cost_rate_per_hour')
            ->orderBy('u.full_name')
            ->get([
                'e.user_id',
                'u.full_name as member_name',
                DB::raw("COALESCE(pm.role_label, 'MEMBER') AS role_label"),
                DB::raw('COALESCE(pm.cost_rate_per_hour, 0) AS cost_rate_per_hour'),
                DB::raw('COALESCE(SUM(e.hours), 0) AS approved_hours'),
                DB::raw('COALESCE(SUM(CASE WHEN e.is_billable THEN e.hours ELSE 0 END), 0) AS billable_hours'),
                DB::raw('COALESCE(SUM(e.hours * COALESCE(pm.cost_rate_per_hour, 0)), 0) AS labor_cost'),
            ]);

        $laborBreakdown = [];
        $internalLaborCost = 0.0;
        $totalApprovedHours = 0.0;

        foreach ($laborRows as $row) {
            $cost = round((float) $row->labor_cost, 2);
            $hours = round((float) $row->approved_hours, 2);
            $internalLaborCost = round($internalLaborCost + $cost, 2);
            $totalApprovedHours = round($totalApprovedHours + $hours, 2);

            $laborBreakdown[] = [
                'user_id' => (string) $row->user_id,
                'member_name' => (string) $row->member_name,
                'role_label' => (string) $row->role_label,
                'cost_rate_per_hour' => round((float) $row->cost_rate_per_hour, 2),
                'approved_hours' => $hours,
                'billable_hours' => round((float) $row->billable_hours, 2),
                'labor_cost' => $cost,
            ];
        }

        // 3. Purchasing PO Committed Costs (APPROVED / PARTIALLY_RECEIVED / FULLY_RECEIVED / RECEIVED)
        $poRows = DB::table('purchase_order_lines as pol')
            ->join('purchase_orders as po', 'po.id', '=', 'pol.purchase_order_id')
            ->join('suppliers as s', 's.id', '=', 'po.supplier_id')
            ->where('pol.tenant_id', $tenantId)
            ->where('po.tenant_id', $tenantId)
            ->whereIn('po.status', ['APPROVED', 'PARTIALLY_RECEIVED', 'FULLY_RECEIVED', 'RECEIVED'])
            ->where('pol.is_asset_capex', false)
            ->where('pol.line_category', '!=', 'ASSET_CAPEX')
            ->where(static function ($q) use ($projectId): void {
                $q->where('pol.project_id', $projectId)
                    ->orWhere(static function ($sub) use ($projectId): void {
                        $sub->whereNull('pol.project_id')->where('po.project_id', $projectId);
                    });
            })
            ->groupBy('po.id', 'po.po_number', 'po.status', 'po.currency_code', 's.name', 'po.created_at')
            ->orderByDesc('po.created_at')
            ->get([
                'po.id',
                'po.po_number',
                'po.status',
                'po.currency_code',
                's.name as supplier_name',
                DB::raw('COALESCE(SUM(ROUND(pol.ordered_qty * pol.unit_price * COALESCE(NULLIF(po.exchange_rate, 0), 1), 4)), 0) AS committed_amount_idr'),
            ]);

        $poItems = [];
        $poCommittedCost = 0.0;
        foreach ($poRows as $po) {
            $amt = round((float) $po->committed_amount_idr, 2);
            $poCommittedCost = round($poCommittedCost + $amt, 2);
            $poItems[] = [
                'id' => (string) $po->id,
                'po_number' => (string) $po->po_number,
                'supplier_name' => (string) $po->supplier_name,
                'status' => (string) $po->status,
                'currency_code' => (string) ($po->currency_code ?: 'IDR'),
                'amount_idr' => $amt,
            ];
        }

        // 4. Purchasing Supplier Bills Posted Costs (VERIFIED / APPROVED / PARTIALLY_PAID / PAID)
        $billRows = DB::table('supplier_bill_lines as sbl')
            ->join('supplier_bills as sb', 'sb.id', '=', 'sbl.supplier_bill_id')
            ->join('suppliers as s', 's.id', '=', 'sb.supplier_id')
            ->where('sbl.tenant_id', $tenantId)
            ->where('sb.tenant_id', $tenantId)
            ->whereIn('sb.status', ['VERIFIED', 'APPROVED', 'PARTIALLY_PAID', 'PAID'])
            ->where('sbl.is_asset_capex', false)
            ->where('sbl.line_category', '!=', 'ASSET_CAPEX')
            ->where(static function ($q) use ($projectId): void {
                $q->where('sbl.project_id', $projectId)
                    ->orWhere(static function ($sub) use ($projectId): void {
                        $sub->whereNull('sbl.project_id')->where('sb.project_id', $projectId);
                    });
            })
            ->groupBy('sb.id', 'sb.bill_number', 'sb.status', 'sb.currency_code', 'sb.due_date', 's.name', 'sb.created_at')
            ->orderByDesc('sb.created_at')
            ->get([
                'sb.id',
                'sb.bill_number',
                'sb.status',
                'sb.currency_code',
                'sb.due_date',
                's.name as supplier_name',
                DB::raw('COALESCE(SUM(ROUND(sbl.qty * sbl.unit_price * COALESCE(NULLIF(sb.exchange_rate, 0), 1) * (CASE WHEN COALESCE(sb.is_vat_creditable, true) THEN 1 ELSE (1 + sbl.tax_rate) END), 4)), 0) AS posted_amount_idr'),
            ]);

        $billItems = [];
        $supplierBillCost = 0.0;
        foreach ($billRows as $bill) {
            $amt = round((float) $bill->posted_amount_idr, 2);
            $supplierBillCost = round($supplierBillCost + $amt, 2);
            $billItems[] = [
                'id' => (string) $bill->id,
                'bill_number' => (string) $bill->bill_number,
                'supplier_name' => (string) $bill->supplier_name,
                'status' => (string) $bill->status,
                'currency_code' => (string) ($bill->currency_code ?: 'IDR'),
                'due_date' => $bill->due_date !== null ? (string) $bill->due_date : null,
                'amount_idr' => $amt,
            ];
        }

        // 5. Manual Journal Expense / COGS lines tagged to project_id (excluding AP_BILL_VERIFY to prevent double-counting)
        $manualRows = DB::table('journal_entry_lines as jel')
            ->join('journal_entries as je', 'je.id', '=', 'jel.journal_entry_id')
            ->join('chart_of_accounts as coa', 'coa.id', '=', 'jel.coa_id')
            ->leftJoin('journal_entries as orig', 'orig.id', '=', 'je.reversal_of_journal_id')
            ->where('jel.tenant_id', $tenantId)
            ->where('je.tenant_id', $tenantId)
            ->where('jel.project_id', $projectId)
            ->where('je.status', 'POSTED')
            ->where(static function ($q): void {
                $q->where('je.source_type', 'MANUAL')
                    ->orWhere(static function ($rev): void {
                        $rev->where('je.source_type', 'REVERSAL')
                            ->where('orig.source_type', 'MANUAL');
                    });
            })
            ->whereIn('coa.account_type', ['EXPENSE', 'COGS'])
            ->groupBy('je.id', 'je.journal_number', 'je.posting_date', 'je.description', 'coa.code', 'coa.name')
            ->orderByDesc('je.posting_date')
            ->get([
                'je.id',
                'je.journal_number',
                'je.posting_date',
                'je.description',
                'coa.code as coa_code',
                'coa.name as coa_name',
                DB::raw('COALESCE(SUM(jel.debit - jel.credit), 0) AS net_expense'),
            ]);

        $manualJournalItems = [];
        $manualJournalCost = 0.0;
        foreach ($manualRows as $mj) {
            $amt = round((float) $mj->net_expense, 2);
            if (abs($amt) < 0.01) {
                continue;
            }
            $manualJournalCost = round($manualJournalCost + $amt, 2);
            $manualJournalItems[] = [
                'journal_id' => (string) $mj->id,
                'journal_number' => (string) $mj->journal_number,
                'posting_date' => (string) $mj->posting_date,
                'description' => (string) $mj->description,
                'coa_code' => (string) $mj->coa_code,
                'coa_name' => (string) $mj->coa_name,
                'amount_idr' => $amt,
            ];
        }

        // 6. P&L Summary, Budget Variance & Margin
        $contractValue = round((float) $project->contract_value, 2);
        $costBudgetAmount = round((float) $project->cost_budget_amount, 2);
        $directPurchasingAndJournalCost = round($supplierBillCost + $manualJournalCost, 2);
        $totalActualCost = round($internalLaborCost + $directPurchasingAndJournalCost, 2);
        $budgetVariance = round($costBudgetAmount - $totalActualCost, 2);
        $budgetUtilizationPct = $costBudgetAmount > 0.0
            ? round(($totalActualCost / $costBudgetAmount) * 100.0, 2)
            : null;
        $netProfit = round($recognizedRevenue - $totalActualCost, 2);
        $profitMarginPct = $recognizedRevenue > 0.0
            ? round(($netProfit / $recognizedRevenue) * 100.0, 2)
            : 0.0;

        return [
            'project_id' => $projectId,
            'project_code' => $project->project_code,
            'project_name' => $project->name,
            'status' => $project->status,
            'summary' => [
                'contract_value' => $contractValue,
                'invoiced_milestone_revenue' => $invoicedMilestoneRevenue,
                'gl_project_revenue' => $glRevenue,
                'recognized_revenue' => $recognizedRevenue,
                'cost_budget_amount' => $costBudgetAmount,
                'internal_labor_cost' => $internalLaborCost,
                'total_approved_hours' => $totalApprovedHours,
                'po_committed_cost' => $poCommittedCost,
                'supplier_bill_cost' => $supplierBillCost,
                'manual_journal_cost' => $manualJournalCost,
                'direct_cost' => $directPurchasingAndJournalCost,
                'total_actual_cost' => $totalActualCost,
                'budget_variance' => $budgetVariance,
                'budget_utilization_pct' => $budgetUtilizationPct,
                'net_profit' => $netProfit,
                'profit_margin_pct' => $profitMarginPct,
            ],
            'labor_breakdown' => $laborBreakdown,
            'purchase_orders' => $poItems,
            'supplier_bills' => $billItems,
            'manual_journals' => $manualJournalItems,
        ];
    }
}
