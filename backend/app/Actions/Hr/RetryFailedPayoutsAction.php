<?php

declare(strict_types=1);

namespace App\Actions\Hr;

use App\Data\StructuredBlockPayload;
use App\Exceptions\DomainBlockException;
use App\Models\CashBankAccount;
use App\Models\PayrollBatch;
use App\Models\PayoutBatch;
use App\Models\PayoutBatchItem;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Retries ONLY FAILED payout_batch_items on a PARTIALLY_FAILED_DISBURSEMENT batch,
 * preventing duplicate disbursements to already COMPLETED recipients and clearing
 * 2120 Hutang Gaji Tertunda (PRD 05 §6.7.3 item 4, Tech 09 §4).
 */
final class RetryFailedPayoutsAction
{
    public function __construct(
        private readonly DisbursePayrollBatchAction $disburseAction,
        private readonly LedgerPostingService $ledger,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, batch: PayrollBatch, retried_count: int}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function execute(
        Tenant $tenant,
        User $actor,
        PayrollBatch $batch,
        array $data,
        ?string $ipAddress = null,
    ): array {
        $actor->loadMissing('roles');

        if ($guardError = $this->disburseAction->enforceAuthorityAndOversight($tenant, $actor, $batch)) {
            return $guardError;
        }

        $updatesByItemId = [];
        foreach ((array) ($data['updates'] ?? []) as $upd) {
            if (! empty($upd['payout_item_id'])) {
                $updatesByItemId[(string) $upd['payout_item_id']] = $upd;
            }
        }

        try {
            [$updatedBatch, $retriedCount] = DB::transaction(function () use ($tenant, $actor, $batch, $updatesByItemId, $ipAddress): array {
                /** @var PayrollBatch $lockedBatch */
                $lockedBatch = PayrollBatch::query()
                    ->where('tenant_id', $tenant->id)
                    ->lockForUpdate()
                    ->findOrFail($batch->id);

                if ($lockedBatch->status !== 'PARTIALLY_FAILED_DISBURSEMENT') {
                    throw new \InvalidArgumentException('Retry is only available for PARTIALLY_FAILED_DISBURSEMENT batches.');
                }

                $payoutBatch = PayoutBatch::query()
                    ->where('tenant_id', $tenant->id)
                    ->where('payroll_batch_id', $lockedBatch->id)
                    ->lockForUpdate()
                    ->latest()
                    ->firstOrFail();

                $failedItems = PayoutBatchItem::query()
                    ->where('tenant_id', $tenant->id)
                    ->where('payout_batch_id', $payoutBatch->id)
                    ->where('status', 'FAILED')
                    ->lockForUpdate()
                    ->get();

                if ($failedItems->isEmpty()) {
                    throw new \InvalidArgumentException('No failed payout items remain to retry.');
                }

                /** @var CashBankAccount $account */
                $account = CashBankAccount::query()
                    ->where('tenant_id', $tenant->id)
                    ->lockForUpdate()
                    ->findOrFail($lockedBatch->cash_bank_account_id ?? $payoutBatch->cash_bank_account_id);

                $retrySum = round((float) $failedItems->sum('amount'), 4);
                $currentBal = round((float) $account->balance, 4);
                if ($currentBal + 0.0001 < $retrySum) {
                    throw new \InvalidArgumentException('Insufficient balance in Cash/Bank account to retry failed payouts.');
                }

                $retriedIds = [];
                foreach ($failedItems as $item) {
                    $upd = $updatesByItemId[$item->id] ?? [];
                    $item->forceFill([
                        'bank_code' => strtoupper(trim((string) ($upd['bank_code'] ?? $item->bank_code))),
                        'account_number' => trim((string) ($upd['account_number'] ?? $item->account_number)),
                        'account_holder_name' => trim((string) ($upd['account_holder_name'] ?? $item->account_holder_name)),
                        'xendit_disbursement_id' => 'xdisb-retry-'.substr(Uuid::v7()->toRfc4122(), 0, 12),
                        'idempotency_key' => Uuid::v7()->toRfc4122(),
                        'retry_count' => (int) $item->retry_count + 1,
                        'status' => 'COMPLETED',
                        'failure_code' => null,
                        'disbursed_at' => now(),
                    ])->save();
                    $retriedIds[] = $item->id;
                }

                $account->forceFill([
                    'balance' => number_format(round($currentBal - $retrySum, 4), 4, '.', ''),
                ])->save();

                $effectiveBranchId = $lockedBatch->branch_id ?: $account->branch_id;
                $this->ledger->post(
                    tenantId: $tenant->id,
                    branchId: $effectiveBranchId,
                    actorId: $actor->id,
                    sourceType: 'PAYROLL',
                    sourceId: $lockedBatch->id,
                    description: "Retry Failed Payroll Payouts ({$lockedBatch->batch_number})",
                    lines: [
                        ['coa_code' => SystemCoaCatalog::PAYROLL_PAYABLE, 'debit' => $retrySum, 'memo' => 'Clear pending payroll payable on retry'],
                        ['coa_id' => $account->coa_id, 'credit' => $retrySum, 'memo' => "Retry disbursement from {$account->name}"],
                    ],
                );

                $payoutBatch->forceFill(['status' => 'COMPLETED'])->save();
                $lockedBatch->forceFill(['status' => 'DISBURSED'])->save();

                $this->auditLogger->logTenantEvent(
                    tenantId: $tenant->id,
                    branchId: $effectiveBranchId,
                    actorId: $actor->id,
                    eventType: 'PAYROLL_FAILED_PAYOUTS_RETRIED',
                    targetType: 'payroll_batch',
                    targetId: $lockedBatch->id,
                    auditMetadata: [
                        'retried_item_ids' => $retriedIds,
                        'retried_amount' => $retrySum,
                    ],
                    ipAddress: $ipAddress,
                );

                return [
                    $lockedBatch->fresh(['branch', 'creator', 'verifier', 'approver', 'disburser', 'items.employee', 'payoutBatch.items']),
                    count($retriedIds),
                ];
            });
        } catch (DomainBlockException $e) {
            return ['ok' => false, 'status' => $e->httpStatus, 'block' => $e->payload];
        } catch (\InvalidArgumentException $e) {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'RETRY_PAYOUT_ERROR', 'message' => $e->getMessage()];
        }

        return ['ok' => true, 'batch' => $updatedBatch, 'retried_count' => $retriedCount];
    }
}
