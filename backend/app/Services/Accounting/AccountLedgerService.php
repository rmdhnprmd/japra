<?php

declare(strict_types=1);

namespace App\Services\Accounting;

use App\Models\Branch;
use App\Models\ChartOfAccount;
use Illuminate\Support\Facades\DB;

/**
 * Generates Account Ledger (General Ledger Detail / Buku Besar per Akun)
 * with Opening Balance, chronological postings, and Running Balance.
 */
final class AccountLedgerService
{
    /**
     * @return array<string, mixed>
     */
    public function generate(
        string $tenantId,
        ChartOfAccount $account,
        ?Branch $branch,
        ?string $dateFrom = null,
        ?string $dateTo = null,
        ?string $sourceType = null,
        ?string $costCenterId = null,
        ?string $departmentId = null,
        ?string $projectId = null,
    ): array {
        $isConsolidated = $branch === null;
        $branchId = $branch?->id;
        $normalizedSource = $sourceType !== null && trim($sourceType) !== ''
            ? strtoupper(trim($sourceType))
            : null;
        $normCostCenter = $costCenterId !== null && trim($costCenterId) !== '' ? trim($costCenterId) : null;
        $normDepartment = $departmentId !== null && trim($departmentId) !== '' ? trim($departmentId) : null;
        $normProject = $projectId !== null && trim($projectId) !== '' ? trim($projectId) : null;

        $normalSide = in_array($account->account_type, ['ASSET', 'COGS', 'EXPENSE'], true)
            ? 'DEBIT'
            : 'CREDIT';

        $signedDelta = static fn (float $debit, float $credit): float => $normalSide === 'DEBIT'
            ? ($debit - $credit)
            : ($credit - $debit);

        $openingBalance = 0.0;
        if ($dateFrom !== null && $dateFrom !== '') {
            $openingRow = DB::table('journal_entry_lines as jel')
                ->join('journal_entries as je', 'je.id', '=', 'jel.journal_entry_id')
                ->where('je.tenant_id', $tenantId)
                ->where('jel.coa_id', $account->id)
                ->when($branchId !== null, static fn ($q) => $q->where('je.branch_id', $branchId))
                ->when($normCostCenter !== null, static fn ($q) => $q->where('jel.cost_center_id', $normCostCenter))
                ->when($normDepartment !== null, static fn ($q) => $q->where('jel.department_id', $normDepartment))
                ->when($normProject !== null, static fn ($q) => $q->where('jel.project_id', $normProject))
                ->where('je.posting_date', '<', $dateFrom)
                ->selectRaw('COALESCE(SUM(jel.debit), 0) as total_debit, COALESCE(SUM(jel.credit), 0) as total_credit')
                ->first();

            if ($openingRow !== null) {
                $openingBalance = round(
                    $signedDelta((float) $openingRow->total_debit, (float) $openingRow->total_credit),
                    4,
                );
            }
        }

        $rows = DB::table('journal_entry_lines as jel')
            ->join('journal_entries as je', 'je.id', '=', 'jel.journal_entry_id')
            ->leftJoin('branches as b', 'b.id', '=', 'je.branch_id')
            ->leftJoin('cost_centers as cc', 'cc.id', '=', 'jel.cost_center_id')
            ->leftJoin('departments as dept', 'dept.id', '=', 'jel.department_id')
            ->leftJoin('projects as prj', 'prj.id', '=', 'jel.project_id')
            ->where('je.tenant_id', $tenantId)
            ->where('jel.coa_id', $account->id)
            ->when($branchId !== null, static fn ($q) => $q->where('je.branch_id', $branchId))
            ->when($dateFrom !== null && $dateFrom !== '', static fn ($q) => $q->where('je.posting_date', '>=', $dateFrom))
            ->when($dateTo !== null && $dateTo !== '', static fn ($q) => $q->where('je.posting_date', '<=', $dateTo))
            ->when($normalizedSource !== null, static fn ($q) => $q->where('je.source_type', $normalizedSource))
            ->when($normCostCenter !== null, static fn ($q) => $q->where('jel.cost_center_id', $normCostCenter))
            ->when($normDepartment !== null, static fn ($q) => $q->where('jel.department_id', $normDepartment))
            ->when($normProject !== null, static fn ($q) => $q->where('jel.project_id', $normProject))
            ->orderBy('je.posting_date')
            ->orderBy('je.created_at')
            ->orderBy('je.id')
            ->orderBy('jel.id')
            ->select([
                'jel.id as line_id',
                'jel.debit',
                'jel.credit',
                'jel.memo',
                'jel.cost_center_id',
                'cc.code as cost_center_code',
                'cc.name as cost_center_name',
                'jel.department_id',
                'dept.code as department_code',
                'dept.name as department_name',
                'jel.project_id',
                'prj.project_code as project_code',
                'prj.name as project_name',
                'je.id as journal_entry_id',
                'je.journal_number',
                'je.posting_date',
                'je.branch_id',
                'b.code as branch_code',
                'b.name as branch_name',
                'je.source_type',
                'je.description',
            ])
            ->get();

        $running = $openingBalance;
        $periodDebit = 0.0;
        $periodCredit = 0.0;
        $entries = [];

        foreach ($rows as $row) {
            $debit = round((float) $row->debit, 4);
            $credit = round((float) $row->credit, 4);
            $periodDebit += $debit;
            $periodCredit += $credit;
            $running = round($running + $signedDelta($debit, $credit), 4);

            $entries[] = [
                'line_id' => (string) $row->line_id,
                'journal_entry_id' => (string) $row->journal_entry_id,
                'journal_number' => (string) $row->journal_number,
                'posting_date' => substr((string) $row->posting_date, 0, 10),
                'branch_id' => (string) $row->branch_id,
                'branch_code' => $row->branch_code !== null ? (string) $row->branch_code : null,
                'branch_name' => $row->branch_name !== null ? (string) $row->branch_name : null,
                'source_type' => (string) $row->source_type,
                'description' => (string) $row->description,
                'memo' => $row->memo !== null ? (string) $row->memo : null,
                'cost_center_id' => $row->cost_center_id !== null ? (string) $row->cost_center_id : null,
                'cost_center_code' => $row->cost_center_code !== null ? (string) $row->cost_center_code : null,
                'cost_center_name' => $row->cost_center_name !== null ? (string) $row->cost_center_name : null,
                'department_id' => $row->department_id !== null ? (string) $row->department_id : null,
                'department_code' => $row->department_code !== null ? (string) $row->department_code : null,
                'department_name' => $row->department_name !== null ? (string) $row->department_name : null,
                'project_id' => $row->project_id !== null ? (string) $row->project_id : null,
                'project_code' => $row->project_code !== null ? (string) $row->project_code : null,
                'project_name' => $row->project_name !== null ? (string) $row->project_name : null,
                'debit' => $debit,
                'credit' => $credit,
                'running_balance' => $running,
            ];
        }

        $periodDebit = round($periodDebit, 4);
        $periodCredit = round($periodCredit, 4);
        $netMovement = round($signedDelta($periodDebit, $periodCredit), 4);
        $closingBalance = round($openingBalance + $netMovement, 4);

        return [
            'view_scope' => $isConsolidated ? 'CONSOLIDATED' : 'BRANCH',
            'branch_id' => $branchId,
            'branch_name' => $branch?->name ?? 'All Branches (Consolidated)',
            'account' => [
                'id' => (string) $account->id,
                'code' => (string) $account->code,
                'name' => (string) $account->name,
                'account_type' => (string) $account->account_type,
                'normal_side' => $normalSide,
            ],
            'filters' => [
                'date_from' => $dateFrom !== '' ? $dateFrom : null,
                'date_to' => $dateTo !== '' ? $dateTo : null,
                'source_type' => $normalizedSource,
                'cost_center_id' => $normCostCenter,
                'department_id' => $normDepartment,
                'project_id' => $normProject,
            ],
            'summary' => [
                'opening_balance' => $openingBalance,
                'period_debit' => $periodDebit,
                'period_credit' => $periodCredit,
                'net_movement' => $netMovement,
                'closing_balance' => $closingBalance,
                'entry_count' => count($entries),
            ],
            'entries' => $entries,
        ];
    }
}
