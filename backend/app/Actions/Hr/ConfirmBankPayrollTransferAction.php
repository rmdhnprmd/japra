<?php

declare(strict_types=1);

namespace App\Actions\Hr;

use App\Models\PayoutBatch;
use App\Models\PayoutBatchItem;
use App\Models\PayrollBatch;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Hr\PayrollPayoutReversalService;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Confirms manual execution of an Indonesian bank mass transfer file (BCA/Mandiri/BNI/BRI),
 * respecting 4-step Payroll SoD & Solo-Admin Strict Auditor Oversight and triggering
 * automatic GL reversal to PAYROLL_PAYABLE (2120) if any items were rejected by the bank.
 */
final class ConfirmBankPayrollTransferAction
{
    public function __construct(
        private readonly DisbursePayrollBatchAction $disburseAction,
        private readonly PayrollPayoutReversalService $reversalService,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: bool, status?: int, block?: array<string, mixed>, batch?: PayrollBatch}
     */
    public function execute(
        Tenant $tenant,
        User $actor,
        PayrollBatch $batch,
        array $data,
        ?string $ipAddress = null,
    ): array {
        $authorityBlock = $this->disburseAction->enforceAuthorityAndOversight($tenant, $actor, $batch);
        if ($authorityBlock !== null) {
            return $authorityBlock;
        }

        $failedItemIds = array_values(array_unique(array_filter(
            array_map('strval', (array) ($data['failed_item_ids'] ?? [])),
            static fn (string $id): bool => $id !== '',
        )));
        $failureReason = trim((string) ($data['failure_reason'] ?? 'Rejected during manual bank mass transfer upload'));
        $transferReference = trim((string) ($data['manual_transfer_reference'] ?? ''));

        $result = DB::transaction(function () use (
            $tenant,
            $actor,
            $batch,
            $failedItemIds,
            $failureReason,
            $transferReference,
            $ipAddress,
        ): array {
            /** @var PayrollBatch $lockedBatch */
            $lockedBatch = PayrollBatch::query()
                ->where('tenant_id', $tenant->id)
                ->lockForUpdate()
                ->findOrFail($batch->id);

            /** @var PayoutBatch|null $payoutBatch */
            $payoutBatch = PayoutBatch::query()
                ->where('tenant_id', $tenant->id)
                ->where('payroll_batch_id', $lockedBatch->id)
                ->lockForUpdate()
                ->orderByDesc('created_at')
                ->first();

            if (! $payoutBatch instanceof PayoutBatch) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'block' => [
                        'error' => 'PAYROLL_NOT_DISBURSED',
                        'rule_code' => 'PAYROLL_NOT_DISBURSED',
                        'message' => 'Initiate bank transfer payout batch before confirming manual execution.',
                    ],
                ];
            }

            if (! in_array($payoutBatch->channel, ['BANK_FILE_EXPORT', 'BANK_TRANSFER'], true)) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'block' => [
                        'error' => 'PAYOUT_NOT_MANUAL_BANK_CHANNEL',
                        'rule_code' => 'PAYOUT_NOT_MANUAL_BANK_CHANNEL',
                        'message' => 'Manual bank confirmation is only permitted for BANK_FILE_EXPORT or BANK_TRANSFER payouts.',
                    ],
                ];
            }

            $pendingItems = PayoutBatchItem::query()
                ->where('tenant_id', $tenant->id)
                ->where('payout_batch_id', $payoutBatch->id)
                ->whereIn('transfer_status', ['PENDING', 'FAILED'])
                ->lockForUpdate()
                ->get();

            if ($pendingItems->isEmpty()) {
                return [
                    'ok' => true,
                    'batch' => $lockedBatch->load(['items.employee:id,employee_code,full_name,user_id,bank_code,bank_account_number', 'payoutBatch.items']),
                ];
            }

            $now = now();
            $newlyFailedIds = [];

            foreach ($pendingItems as $pi) {
                if (in_array($pi->id, $failedItemIds, true)) {
                    $newlyFailedIds[] = $pi->id;
                    $pi->forceFill([
                        'status' => 'FAILED',
                        'transfer_status' => 'FAILED',
                        'provider_status' => 'MANUAL_BANK_REJECTED',
                        'provider_updated_at' => $now,
                        'failure_code' => 'BANK_REJECTED',
                        'failure_reason' => $failureReason,
                    ])->save();
                } else {
                    $pi->forceFill([
                        'status' => 'COMPLETED',
                        'transfer_status' => 'DISBURSED',
                        'provider_status' => 'MANUAL_BANK_CONFIRMED',
                        'provider_updated_at' => $now,
                        'external_reference' => $transferReference !== '' ? $transferReference : ($pi->external_reference ?: $payoutBatch->batch_reference),
                        'disbursed_at' => $now,
                        'failure_code' => null,
                        'failure_reason' => null,
                    ])->save();
                }
            }

            if ($newlyFailedIds !== []) {
                $this->reversalService->reverseUnreversedFailedItems(
                    tenantId: $tenant->id,
                    payoutBatch: $payoutBatch,
                    payrollBatch: $lockedBatch,
                    actorId: $actor->id,
                    postingDate: $now,
                    onlyItemIds: $newlyFailedIds,
                );
            }

            $payoutBatch->forceFill([
                'manual_confirmed_at' => $now,
                'manual_confirmed_by' => $actor->id,
                'manual_transfer_reference' => $transferReference !== '' ? $transferReference : $payoutBatch->manual_transfer_reference,
            ])->save();

            $summary = $this->reversalService->syncBatchStatuses($tenant->id, $payoutBatch, $lockedBatch);

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $lockedBatch->branch_id,
                actorId: $actor->id,
                eventType: 'PAYROLL_MANUAL_BANK_TRANSFER_CONFIRMED',
                targetType: 'payroll_batch',
                targetId: $lockedBatch->id,
                auditMetadata: [
                    'payout_batch_id' => $payoutBatch->id,
                    'channel' => $payoutBatch->channel,
                    'bank_export_format' => $payoutBatch->bank_export_format,
                    'disbursed_count' => $summary['disbursed'],
                    'failed_count' => $summary['failed'],
                    'has_reference' => $transferReference !== '',
                ],
                ipAddress: $ipAddress,
            );

            return [
                'ok' => true,
                'batch' => $lockedBatch->fresh(['branch:id,name,code', 'creator:id,full_name', 'verifier:id,full_name', 'approver:id,full_name', 'disburser:id,full_name', 'items.employee:id,employee_code,full_name,user_id,bank_code,bank_account_number', 'payoutBatch.items']),
            ];
        });

        return $result;
    }
}
