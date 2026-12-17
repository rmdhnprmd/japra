<?php

declare(strict_types=1);

namespace App\Services\Accounting;

use App\Models\Branch;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * Generates Branch and Consolidated AR Aging & AP Aging Schedules across 5 standard buckets:
 * Current (not due / 0 days overdue), 1-30, 31-60, 61-90, and >90 days overdue.
 */
final class AgingReportService
{
    /**
     * @return array<string, mixed>
     */
    public function arAging(string $tenantId, ?Branch $branch, ?string $asOfDate = null): array
    {
        $cutoff = ($asOfDate !== null && trim($asOfDate) !== '')
            ? trim($asOfDate)
            : Carbon::now('Asia/Jakarta')->toDateString();
        $cutoffTimestamp = Carbon::parse($cutoff, 'Asia/Jakarta')->endOfDay();

        $rows = DB::table('sales_invoices as si')
            ->join('customers as c', 'c.id', '=', 'si.customer_id')
            ->leftJoin('branches as b', 'b.id', '=', 'si.branch_id')
            ->where('si.tenant_id', $tenantId)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('si.branch_id', $branch->id))
            ->whereIn('si.status', ['ISSUED', 'PARTIALLY_PAID'])
            ->where('si.created_at', '<=', $cutoffTimestamp)
            ->select([
                'si.id',
                'si.branch_id',
                'b.code as branch_code',
                'b.name as branch_name',
                'si.customer_id as counterparty_id',
                'c.name as counterparty_name',
                'c.phone_number as counterparty_phone',
                'si.invoice_number as document_number',
                'si.status',
                'si.total_amount',
                'si.paid_amount',
                'si.credited_amount',
                'si.due_date',
                'si.created_at',
            ])
            ->get();

        $documents = [];
        foreach ($rows as $row) {
            $totalAmount = round((float) $row->total_amount, 4);
            $paidAmount = round((float) ($row->paid_amount ?? 0.0), 4);
            $creditedAmount = round((float) ($row->credited_amount ?? 0.0), 4);
            $openBalance = max(0.0, round($totalAmount - $paidAmount - $creditedAmount, 4));
            if ($openBalance < 0.01) {
                continue;
            }

            $documents[] = [
                'id' => (string) $row->id,
                'branch_id' => (string) $row->branch_id,
                'branch_code' => $row->branch_code !== null ? (string) $row->branch_code : null,
                'branch_name' => $row->branch_name !== null ? (string) $row->branch_name : null,
                'counterparty_id' => (string) $row->counterparty_id,
                'counterparty_name' => (string) $row->counterparty_name,
                'counterparty_phone' => $row->counterparty_phone !== null ? (string) $row->counterparty_phone : null,
                'document_number' => (string) $row->document_number,
                'status' => (string) $row->status,
                'total_amount' => $totalAmount,
                'settled_amount' => round($paidAmount + $creditedAmount, 4),
                'open_balance' => $openBalance,
                'due_date' => substr((string) $row->due_date, 0, 10),
                'issue_date' => substr((string) $row->created_at, 0, 10),
            ];
        }

        return $this->buildSchedule(
            reportType: 'AR_AGING',
            branch: $branch,
            cutoff: $cutoff,
            documents: $documents,
        );
    }

    /**
     * @return array<string, mixed>
     */
    public function apAging(string $tenantId, ?Branch $branch, ?string $asOfDate = null): array
    {
        $cutoff = ($asOfDate !== null && trim($asOfDate) !== '')
            ? trim($asOfDate)
            : Carbon::now('Asia/Jakarta')->toDateString();
        $cutoffTimestamp = Carbon::parse($cutoff, 'Asia/Jakarta')->endOfDay();

        $rows = DB::table('supplier_bills as sb')
            ->join('suppliers as s', 's.id', '=', 'sb.supplier_id')
            ->leftJoin('branches as b', 'b.id', '=', 'sb.branch_id')
            ->where('sb.tenant_id', $tenantId)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('sb.branch_id', $branch->id))
            ->whereIn('sb.status', ['PENDING_VERIFICATION', 'VERIFIED', 'APPROVED', 'PARTIALLY_PAID'])
            ->where('sb.created_at', '<=', $cutoffTimestamp)
            ->select([
                'sb.id',
                'sb.branch_id',
                'b.code as branch_code',
                'b.name as branch_name',
                'sb.supplier_id as counterparty_id',
                's.name as counterparty_name',
                's.phone_number as counterparty_phone',
                'sb.bill_number as document_number',
                'sb.status',
                'sb.total_amount',
                'sb.pph_withheld_amount',
                'sb.paid_amount',
                'sb.debited_amount',
                'sb.due_date',
                'sb.created_at',
            ])
            ->get();

        $documents = [];
        foreach ($rows as $row) {
            $totalAmount = round((float) $row->total_amount, 4);
            $pphWithheld = round((float) ($row->pph_withheld_amount ?? 0.0), 4);
            $paidAmount = round((float) ($row->paid_amount ?? 0.0), 4);
            $debitedAmount = round((float) ($row->debited_amount ?? 0.0), 4);
            $openBalance = max(0.0, round($totalAmount - $pphWithheld - $paidAmount - $debitedAmount, 4));
            if ($openBalance < 0.01) {
                continue;
            }

            $documents[] = [
                'id' => (string) $row->id,
                'branch_id' => (string) $row->branch_id,
                'branch_code' => $row->branch_code !== null ? (string) $row->branch_code : null,
                'branch_name' => $row->branch_name !== null ? (string) $row->branch_name : null,
                'counterparty_id' => (string) $row->counterparty_id,
                'counterparty_name' => (string) $row->counterparty_name,
                'counterparty_phone' => $row->counterparty_phone !== null ? (string) $row->counterparty_phone : null,
                'document_number' => (string) $row->document_number,
                'status' => (string) $row->status,
                'total_amount' => $totalAmount,
                'settled_amount' => round($paidAmount + $debitedAmount, 4),
                'open_balance' => $openBalance,
                'due_date' => substr((string) $row->due_date, 0, 10),
                'issue_date' => substr((string) $row->created_at, 0, 10),
            ];
        }

        return $this->buildSchedule(
            reportType: 'AP_AGING',
            branch: $branch,
            cutoff: $cutoff,
            documents: $documents,
        );
    }

    /**
     * @param  list<array{
     *   id: string,
     *   branch_id: string,
     *   branch_code: ?string,
     *   branch_name: ?string,
     *   counterparty_id: string,
     *   counterparty_name: string,
     *   counterparty_phone: ?string,
     *   document_number: string,
     *   status: string,
     *   total_amount: float,
     *   settled_amount: float,
     *   open_balance: float,
     *   due_date: string,
     *   issue_date: string
     * }>  $documents
     * @return array<string, mixed>
     */
    private function buildSchedule(
        string $reportType,
        ?Branch $branch,
        string $cutoff,
        array $documents,
    ): array {
        $isConsolidated = $branch === null;
        $cutoffDay = Carbon::parse($cutoff)->startOfDay();
        $grouped = [];

        $summaryTotals = [
            'current' => 0.0,
            'days_1_30' => 0.0,
            'days_31_60' => 0.0,
            'days_61_90' => 0.0,
            'days_over_90' => 0.0,
            'total_outstanding' => 0.0,
            'total_overdue' => 0.0,
        ];

        foreach ($documents as $doc) {
            $dueDay = Carbon::parse($doc['due_date'])->startOfDay();
            $daysOverdue = max(0, (int) $dueDay->diffInDays($cutoffDay, false));
            $bucket = $this->resolveBucket($daysOverdue);
            $open = $doc['open_balance'];

            $counterpartyId = $doc['counterparty_id'];
            if (! isset($grouped[$counterpartyId])) {
                $grouped[$counterpartyId] = [
                    'counterparty_id' => $counterpartyId,
                    'counterparty_name' => $doc['counterparty_name'],
                    'counterparty_phone' => $doc['counterparty_phone'],
                    'current' => 0.0,
                    'days_1_30' => 0.0,
                    'days_31_60' => 0.0,
                    'days_61_90' => 0.0,
                    'days_over_90' => 0.0,
                    'total_outstanding' => 0.0,
                    'overdue_amount' => 0.0,
                    'document_count' => 0,
                    'documents' => [],
                ];
            }

            $grouped[$counterpartyId][$bucket] = round($grouped[$counterpartyId][$bucket] + $open, 4);
            $grouped[$counterpartyId]['total_outstanding'] = round($grouped[$counterpartyId]['total_outstanding'] + $open, 4);
            if ($daysOverdue > 0) {
                $grouped[$counterpartyId]['overdue_amount'] = round($grouped[$counterpartyId]['overdue_amount'] + $open, 4);
                $summaryTotals['total_overdue'] = round($summaryTotals['total_overdue'] + $open, 4);
            }
            $grouped[$counterpartyId]['document_count']++;
            $grouped[$counterpartyId]['documents'][] = [
                'id' => $doc['id'],
                'document_number' => $doc['document_number'],
                'branch_id' => $doc['branch_id'],
                'branch_code' => $doc['branch_code'],
                'branch_name' => $doc['branch_name'],
                'status' => $doc['status'],
                'issue_date' => $doc['issue_date'],
                'due_date' => $doc['due_date'],
                'days_overdue' => $daysOverdue,
                'bucket' => $bucket,
                'total_amount' => $doc['total_amount'],
                'settled_amount' => $doc['settled_amount'],
                'open_balance' => $open,
            ];

            $summaryTotals[$bucket] = round($summaryTotals[$bucket] + $open, 4);
            $summaryTotals['total_outstanding'] = round($summaryTotals['total_outstanding'] + $open, 4);
        }

        $rows = array_values($grouped);
        foreach ($rows as &$partyRow) {
            usort($partyRow['documents'], static function (array $a, array $b): int {
                $cmp = $b['days_overdue'] <=> $a['days_overdue'];

                return $cmp !== 0 ? $cmp : strcmp($a['due_date'], $b['due_date']);
            });
        }
        unset($partyRow);

        usort($rows, static function (array $a, array $b): int {
            $cmp = $b['total_outstanding'] <=> $a['total_outstanding'];

            return $cmp !== 0 ? $cmp : strcmp($a['counterparty_name'], $b['counterparty_name']);
        });

        $overduePct = $summaryTotals['total_outstanding'] > 0
            ? round(($summaryTotals['total_overdue'] / $summaryTotals['total_outstanding']) * 100, 2)
            : 0.0;

        return [
            'report_type' => $reportType,
            'view_scope' => $isConsolidated ? 'CONSOLIDATED' : 'BRANCH',
            'branch_id' => $branch?->id,
            'branch_name' => $branch?->name ?? 'All Branches (Consolidated)',
            'as_of_date' => $cutoff,
            'summary' => [
                'current' => $summaryTotals['current'],
                'days_1_30' => $summaryTotals['days_1_30'],
                'days_31_60' => $summaryTotals['days_31_60'],
                'days_61_90' => $summaryTotals['days_61_90'],
                'days_over_90' => $summaryTotals['days_over_90'],
                'total_outstanding' => $summaryTotals['total_outstanding'],
                'total_overdue' => $summaryTotals['total_overdue'],
                'overdue_percentage' => $overduePct,
                'counterparty_count' => count($rows),
                'document_count' => count($documents),
            ],
            'rows' => $rows,
        ];
    }

    private function resolveBucket(int $daysOverdue): string
    {
        if ($daysOverdue <= 0) {
            return 'current';
        }
        if ($daysOverdue <= 30) {
            return 'days_1_30';
        }
        if ($daysOverdue <= 60) {
            return 'days_31_60';
        }
        if ($daysOverdue <= 90) {
            return 'days_61_90';
        }

        return 'days_over_90';
    }
}
