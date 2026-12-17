<?php

declare(strict_types=1);

namespace App\Services\Hr;

use App\Models\Branch;
use App\Models\CashBankAccount;
use App\Models\JournalEntry;
use App\Models\PayoutBatch;
use App\Models\PayoutBatchItem;
use App\Models\PayrollBatch;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * Shared payroll disbursement GL reversal & parent status synchronization helper.
 * Used identically across synchronous Xendit rejections, async webhook failures,
 * manual bank transfer partial failures, and selective retries.
 */
final class PayrollPayoutReversalService
{
    public function __construct(
        private readonly LedgerPostingService $ledger,
    ) {}

    /**
     * Reverses failed payout items back to PAYROLL_PAYABLE (2120) and restores cash/bank balance.
     * Idempotent: only reverses failed items where reversal_journal_entry_id is null.
     *
     * @param  list<string>|null  $onlyItemIds
     */
    public function reverseUnreversedFailedItems(
        string $tenantId,
        PayoutBatch $payoutBatch,
        PayrollBatch $payrollBatch,
        ?string $actorId = null,
        ?Carbon $postingDate = null,
        ?array $onlyItemIds = null,
    ): ?JournalEntry {
        $failedQuery = PayoutBatchItem::query()
            ->where('tenant_id', $tenantId)
            ->where('payout_batch_id', $payoutBatch->id)
            ->where('transfer_status', 'FAILED')
            ->whereNull('reversal_journal_entry_id')
            ->lockForUpdate();

        if ($onlyItemIds !== null && $onlyItemIds !== []) {
            $failedQuery->whereIn('id', $onlyItemIds);
        }

        $failedItems = $failedQuery->get();
        if ($failedItems->isEmpty()) {
            return null;
        }

        $failedAmount = round((float) $failedItems->sum('amount'), 4);
        if ($failedAmount <= 0.0001) {
            return null;
        }

        $bank = null;
        if ($payoutBatch->cash_bank_account_id !== null) {
            $bank = CashBankAccount::query()
                ->where('tenant_id', $tenantId)
                ->lockForUpdate()
                ->find($payoutBatch->cash_bank_account_id);
        }

        if (! $bank instanceof CashBankAccount || $bank->coa_id === null) {
            throw new \RuntimeException('Payout batch cash/bank account or CoA is missing for GL reversal.');
        }

        $branchId = $payrollBatch->branch_id
            ?? $payoutBatch->branch_id
            ?? $bank->branch_id
            ?? Branch::query()->where('tenant_id', $tenantId)->orderBy('created_at')->value('id');

        if (! is_string($branchId) || $branchId === '') {
            throw new \RuntimeException('Unable to resolve branch for payroll reversal journal entry.');
        }

        $effectiveActorId = $actorId
            ?: $payoutBatch->authorized_by_user_id
            ?: $payrollBatch->disbursed_by
            ?: $payrollBatch->created_by;

        $reversalJournal = $this->ledger->post(
            tenantId: $tenantId,
            branchId: $branchId,
            actorId: (string) $effectiveActorId,
            sourceType: 'PAYROLL_REVERSAL',
            sourceId: $payrollBatch->id,
            description: "Payroll Failed Payout Reversal {$payrollBatch->batch_number}",
            lines: [
                [
                    'coa_id' => $bank->coa_id,
                    'debit' => $failedAmount,
                    'credit' => 0,
                    'memo' => "Failed bank payout restoration {$payrollBatch->batch_number}",
                ],
                [
                    'coa_code' => SystemCoaCatalog::PAYROLL_PAYABLE,
                    'debit' => 0,
                    'credit' => $failedAmount,
                    'memo' => 'Pending Salary Payable (2120) — failed payout items',
                ],
            ],
            postingDate: $postingDate ?? now(),
            reversalOfJournalId: $payrollBatch->disbursement_journal_entry_id,
            defaultCostCenterId: $payrollBatch->cost_center_id,
            defaultDepartmentId: $payrollBatch->department_id,
            defaultProjectId: $payrollBatch->project_id,
        );

        $bank->balance = number_format((float) $bank->balance + $failedAmount, 4, '.', '');
        $bank->save();

        PayoutBatchItem::query()
            ->where('tenant_id', $tenantId)
            ->whereIn('id', $failedItems->pluck('id')->all())
            ->update([
                'reversal_journal_entry_id' => $reversalJournal->id,
                'updated_at' => now(),
            ]);

        $payrollBatch->reversal_journal_entry_id = $reversalJournal->id;
        $payrollBatch->save();

        return $reversalJournal;
    }

    /**
     * Recomputes parent payout_batches.status and payroll_batches.status from item transfer statuses.
     *
     * @return array{payout_status: string, payroll_status: string, disbursed: int, failed: int, pending: int}
     */
    public function syncBatchStatuses(string $tenantId, PayoutBatch $payoutBatch, PayrollBatch $payrollBatch): array
    {
        $counts = DB::table('payout_batch_items')
            ->where('tenant_id', $tenantId)
            ->where('payout_batch_id', $payoutBatch->id)
            ->selectRaw('transfer_status, COUNT(*) AS cnt')
            ->groupBy('transfer_status')
            ->pluck('cnt', 'transfer_status')
            ->all();

        $disbursed = (int) ($counts['DISBURSED'] ?? 0);
        $failed = (int) ($counts['FAILED'] ?? 0);
        $pending = (int) ($counts['PENDING'] ?? 0);
        $total = $disbursed + $failed + $pending;

        $payoutStatus = 'PROCESSING';
        if ($total > 0 && $disbursed === $total) {
            $payoutStatus = 'COMPLETED';
        } elseif ($total > 0 && $failed === $total) {
            $payoutStatus = 'FAILED';
        } elseif ($failed > 0) {
            $payoutStatus = 'PARTIAL_FAILURE';
        }

        $payrollStatus = $failed > 0 ? 'PARTIALLY_FAILED_DISBURSEMENT' : 'DISBURSED';

        $payoutBatch->status = $payoutStatus;
        $payoutBatch->save();

        $payrollBatch->status = $payrollStatus;
        $payrollBatch->save();

        return [
            'payout_status' => $payoutStatus,
            'payroll_status' => $payrollStatus,
            'disbursed' => $disbursed,
            'failed' => $failed,
            'pending' => $pending,
        ];
    }
}
