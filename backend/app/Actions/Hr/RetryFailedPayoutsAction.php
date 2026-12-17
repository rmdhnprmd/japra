<?php

declare(strict_types=1);

namespace App\Actions\Hr;

use App\Contracts\Payment\PaymentGatewayInterface;
use App\Data\StructuredBlockPayload;
use App\DTO\Payment\CreateDisbursementDTO;
use App\DTO\Payment\DisbursementResultDTO;
use App\Exceptions\DomainBlockException;
use App\Models\CashBankAccount;
use App\Models\PayoutBatch;
use App\Models\PayoutBatchItem;
use App\Models\PayrollBatch;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\Hr\PayoutIdempotencyKey;
use App\Services\Hr\PayrollPayoutReversalService;
use App\Services\Payment\Mock\FakePaymentService;
use App\Services\Payment\Xendit\XenditPaymentService;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Retries ONLY FAILED payout_batch_items on a PARTIALLY_FAILED_DISBURSEMENT batch,
 * preventing duplicate disbursements to already DISBURSED recipients and clearing
 * 2120 Hutang Gaji Tertunda (PRD 05 §6.7.3 item 4, Tech 09 §4).
 */
final class RetryFailedPayoutsAction
{
    public function __construct(
        private readonly DisbursePayrollBatchAction $disburseAction,
        private readonly LedgerPostingService $ledger,
        private readonly SecurityAuditLogger $auditLogger,
        private readonly PaymentGatewayInterface $paymentGateway,
        private readonly PayrollPayoutReversalService $reversalService,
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
            [$updatedBatch, $payoutBatch, $dispatchedDtos, $retriedIds, $retrySum, $effectiveBranchId] = DB::transaction(function () use ($tenant, $actor, $batch, $updatesByItemId, $ipAddress): array {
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

                $channel = strtoupper(trim((string) ($payoutBatch->channel ?: 'XENPAYOUTS')));

                $failedItems = PayoutBatchItem::query()
                    ->where('tenant_id', $tenant->id)
                    ->where('payout_batch_id', $payoutBatch->id)
                    ->where(static function ($q): void {
                        $q->where('transfer_status', 'FAILED')
                            ->orWhere('status', 'FAILED');
                    })
                    ->with('payrollBatchItem.employee')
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

                $isImmediateManual = $channel === 'BANK_TRANSFER';
                $retriedIds = [];
                /** @var list<array{payout_item_id: string, dto: CreateDisbursementDTO}> $dispatchedDtos */
                $dispatchedDtos = [];

                foreach ($failedItems as $item) {
                    $upd = $updatesByItemId[$item->id] ?? [];
                    $newRetryCount = (int) $item->retry_count + 1;
                    $bankCode = strtoupper(trim((string) ($upd['bank_code'] ?? $item->bank_code)));
                    $accountNumber = trim((string) ($upd['bank_account_number'] ?? $upd['account_number'] ?? $item->account_number));
                    $accountHolder = trim((string) ($upd['bank_account_holder'] ?? $upd['account_holder_name'] ?? $item->account_holder_name));
                    $itemIdemKey = PayoutIdempotencyKey::forItem(
                        $lockedBatch->id,
                        (string) ($item->payroll_batch_item_id ?: $item->id),
                        $newRetryCount,
                    );

                    $item->forceFill([
                        'bank_code' => $bankCode,
                        'account_number' => $accountNumber,
                        'account_holder_name' => $accountHolder,
                        'idempotency_key' => $itemIdemKey,
                        'retry_count' => $newRetryCount,
                        'status' => $isImmediateManual ? 'COMPLETED' : 'PENDING',
                        'transfer_status' => $isImmediateManual ? 'DISBURSED' : 'PENDING',
                        'provider_status' => $isImmediateManual ? 'MANUAL_BANK_CONFIRMED' : 'AWAITING_RETRY_DISPATCH',
                        'provider_updated_at' => now(),
                        'failure_code' => null,
                        'failure_reason' => null,
                        'reversal_journal_entry_id' => null,
                        'disbursed_at' => $isImmediateManual ? now() : null,
                    ])->save();
                    $retriedIds[] = $item->id;

                    if ($channel === 'XENPAYOUTS') {
                        $empEmail = $item->payrollBatchItem?->employee?->contact_email;
                        $dispatchedDtos[] = [
                            'payout_item_id' => $item->id,
                            'dto' => new CreateDisbursementDTO(
                                externalId: $item->id,
                                bankCode: $bankCode,
                                accountNumber: $accountNumber,
                                accountHolderName: $accountHolder,
                                amount: (float) $item->amount,
                                description: "Payroll Retry #{$newRetryCount} {$lockedBatch->batch_number}",
                                idempotencyKey: $itemIdemKey,
                                emailTo: $empEmail ? [trim($empEmail)] : [],
                            ),
                        ];
                    }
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
                    defaultCostCenterId: $lockedBatch->cost_center_id,
                    defaultDepartmentId: $lockedBatch->department_id,
                    defaultProjectId: $lockedBatch->project_id,
                );

                if ($channel !== 'XENPAYOUTS') {
                    $this->reversalService->syncBatchStatuses($tenant->id, $payoutBatch, $lockedBatch);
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
                            'channel' => $channel,
                        ],
                        ipAddress: $ipAddress,
                    );
                }

                return [
                    $lockedBatch->fresh(['branch', 'creator', 'verifier', 'approver', 'disburser', 'items.employee', 'payoutBatch.items']),
                    $payoutBatch->fresh('items'),
                    $dispatchedDtos,
                    $retriedIds,
                    $retrySum,
                    $effectiveBranchId,
                ];
            });

            if (strtoupper((string) ($payoutBatch->channel ?: 'XENPAYOUTS')) === 'XENPAYOUTS' && $dispatchedDtos !== []) {
                $gateway = $this->resolveProductionSafeXenditGateway();
                $subAccountId = trim((string) ($tenant->xendit_sub_account_id ?? ''));
                $subAccountArg = $subAccountId !== '' ? $subAccountId : null;

                /** @var list<array{payout_item_id: string, result: DisbursementResultDTO}> $responses */
                $responses = [];
                foreach ($dispatchedDtos as $entry) {
                    $responses[] = [
                        'payout_item_id' => $entry['payout_item_id'],
                        'result' => $gateway->createDisbursement($entry['dto'], $subAccountArg),
                    ];
                }

                $updatedBatch = DB::transaction(function () use (
                    $tenant,
                    $actor,
                    $updatedBatch,
                    $payoutBatch,
                    $responses,
                    $retriedIds,
                    $retrySum,
                    $effectiveBranchId,
                    $ipAddress,
                ): PayrollBatch {
                    /** @var PayrollBatch $lockedBatch */
                    $lockedBatch = PayrollBatch::query()
                        ->where('tenant_id', $tenant->id)
                        ->lockForUpdate()
                        ->findOrFail($updatedBatch->id);

                    /** @var PayoutBatch $lockedPayout */
                    $lockedPayout = PayoutBatch::query()
                        ->where('tenant_id', $tenant->id)
                        ->lockForUpdate()
                        ->findOrFail($payoutBatch->id);

                    $now = now();
                    $newlyFailedIds = [];
                    foreach ($responses as $entry) {
                        /** @var PayoutBatchItem|null $pi */
                        $pi = PayoutBatchItem::query()
                            ->where('tenant_id', $tenant->id)
                            ->lockForUpdate()
                            ->find($entry['payout_item_id']);
                        if (! $pi instanceof PayoutBatchItem) {
                            continue;
                        }

                        $res = $entry['result'];
                        $itemStatus = match ($res->transferStatus) {
                            'DISBURSED' => 'COMPLETED',
                            'FAILED' => 'FAILED',
                            default => 'PROCESSING',
                        };
                        if ($res->transferStatus === 'FAILED') {
                            $newlyFailedIds[] = $pi->id;
                        }

                        $pi->forceFill([
                            'xendit_disbursement_id' => $res->providerId !== '' ? $res->providerId : $pi->xendit_disbursement_id,
                            'external_reference' => $res->providerId !== '' ? $res->providerId : $res->externalId,
                            'transfer_status' => $res->transferStatus,
                            'status' => $itemStatus,
                            'provider_status' => $res->providerStatus,
                            'provider_updated_at' => $now,
                            'failure_code' => $res->transferStatus === 'FAILED' ? $res->failureCode : null,
                            'failure_reason' => $res->transferStatus === 'FAILED' ? $res->failureReason : null,
                            'disbursed_at' => $res->transferStatus === 'DISBURSED' ? $now : $pi->disbursed_at,
                        ])->save();
                    }

                    if ($newlyFailedIds !== []) {
                        $this->reversalService->reverseUnreversedFailedItems(
                            tenantId: $tenant->id,
                            payoutBatch: $lockedPayout,
                            payrollBatch: $lockedBatch,
                            actorId: $actor->id,
                            postingDate: $now,
                            onlyItemIds: $newlyFailedIds,
                        );
                    }

                    $this->reversalService->syncBatchStatuses($tenant->id, $lockedPayout, $lockedBatch);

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
                            'newly_failed_count' => count($newlyFailedIds),
                            'channel' => 'XENPAYOUTS',
                        ],
                        ipAddress: $ipAddress,
                    );

                    return $lockedBatch->fresh(['branch', 'creator', 'verifier', 'approver', 'disburser', 'items.employee', 'payoutBatch.items']);
                });
            }
        } catch (DomainBlockException $e) {
            return ['ok' => false, 'status' => $e->httpStatus, 'block' => $e->payload];
        } catch (\InvalidArgumentException $e) {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'RETRY_PAYOUT_ERROR', 'message' => $e->getMessage()];
        }

        return ['ok' => true, 'batch' => $updatedBatch, 'retried_count' => count($retriedIds)];
    }

    private function resolveProductionSafeXenditGateway(): PaymentGatewayInterface
    {
        $secret = trim((string) config('services.xendit.secret_key', ''));
        $callbackToken = trim((string) config('services.xendit.callback_token', ''));

        if (app()->environment('production') && ($secret === '' || $callbackToken === '')) {
            throw new \RuntimeException('Xendit disbursement credentials (XENDIT_SECRET_KEY and XENDIT_CALLBACK_TOKEN) are required in production.');
        }

        if ($secret !== '' && $this->paymentGateway instanceof FakePaymentService) {
            return new XenditPaymentService(
                secretKey: $secret,
                baseUrl: (string) config('services.xendit.base_url', 'https://api.xendit.co'),
            );
        }

        if (app()->environment('production') && $this->paymentGateway instanceof FakePaymentService) {
            throw new \RuntimeException('FakePaymentService is forbidden in production for payroll disbursements.');
        }

        return $this->paymentGateway;
    }
}
