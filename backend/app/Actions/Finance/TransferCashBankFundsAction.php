<?php

declare(strict_types=1);

namespace App\Actions\Finance;

use App\Data\StructuredBlockPayload;
use App\Exceptions\DomainBlockException;
use App\Models\Branch;
use App\Models\CashBankAccount;
use App\Models\JournalEntry;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\LedgerPostingService;
use App\Services\SecurityAuditLogger;
use App\Services\Sod\SodRuleEngine;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Executes an internal fund transfer between two active Cash/Bank accounts
 * within the same branch and posts a balanced General Ledger transfer journal.
 */
final class TransferCashBankFundsAction
{
    public function __construct(
        private readonly LedgerPostingService $ledger,
        private readonly SodRuleEngine $sodEngine,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, journal: JournalEntry, source_account: CashBankAccount, destination_account: CashBankAccount}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function execute(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        array $data,
        ?string $ipAddress = null,
    ): array {
        $sourceId = trim((string) ($data['source_account_id'] ?? ''));
        $destId = trim((string) ($data['destination_account_id'] ?? ''));

        if ($sourceId === '' || $destId === '' || $sourceId === $destId) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'SAME_ACCOUNT_TRANSFER',
                'message' => 'Source and destination Cash/Bank accounts must be different.',
            ];
        }

        $amount = round((float) ($data['amount'] ?? 0), 4);
        if ($amount <= 0.0) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'INVALID_TRANSFER_AMOUNT',
                'message' => 'Transfer amount must be greater than zero.',
            ];
        }

        $ref = isset($data['reference']) ? trim((string) $data['reference']) : '';
        $notes = isset($data['notes']) ? (trim((string) $data['notes']) ?: null) : null;
        $transferDate = Carbon::parse((string) ($data['transfer_date'] ?? now()->toDateString()));

        try {
            /** @var array{ok: true, journal: JournalEntry, source_account: CashBankAccount, destination_account: CashBankAccount}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string} $result */
            $result = DB::transaction(function () use (
                $tenant,
                $branch,
                $actor,
                $sourceId,
                $destId,
                $amount,
                $ref,
                $notes,
                $transferDate,
                $ipAddress,
            ): array {
                // Lock accounts in deterministic UUID order to avoid deadlocks on concurrent transfers.
                $orderedIds = [$sourceId, $destId];
                sort($orderedIds);

                $lockedMap = [];
                foreach ($orderedIds as $accountId) {
                    $account = CashBankAccount::query()
                        ->where('tenant_id', $tenant->id)
                        ->lockForUpdate()
                        ->find($accountId);

                    if (! $account instanceof CashBankAccount) {
                        return [
                            'ok' => false,
                            'status' => Response::HTTP_NOT_FOUND,
                            'error' => 'CASH_BANK_ACCOUNT_NOT_FOUND',
                            'message' => 'Source or destination Cash/Bank account not found.',
                        ];
                    }

                    $lockedMap[$accountId] = $account;
                }

                $source = $lockedMap[$sourceId];
                $dest = $lockedMap[$destId];

                if ($source->branch_id !== $branch->id) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_FORBIDDEN,
                        'block' => $this->sodEngine->branchContextMismatch($branch->id, $source->branch_id),
                    ];
                }

                if ($dest->branch_id !== $branch->id) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_FORBIDDEN,
                        'block' => $this->sodEngine->branchContextMismatch($branch->id, $dest->branch_id),
                    ];
                }

                if (! $source->is_active || ! $dest->is_active) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                        'error' => 'CASH_BANK_ACCOUNT_INACTIVE',
                        'message' => 'Both source and destination Cash/Bank accounts must be active.',
                    ];
                }

                $sourceBalance = round((float) $source->balance, 4);
                if ($sourceBalance + 0.0001 < $amount) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                        'error' => 'INSUFFICIENT_BALANCE',
                        'message' => sprintf(
                            'Insufficient balance in %s (available: Rp %s, required: Rp %s).',
                            $source->name,
                            number_format($sourceBalance, 0, ',', '.'),
                            number_format($amount, 0, ',', '.'),
                        ),
                    ];
                }

                $source->forceFill([
                    'balance' => number_format(round($sourceBalance - $amount, 4), 4, '.', ''),
                ])->save();

                $dest->forceFill([
                    'balance' => number_format(round((float) $dest->balance + $amount, 4), 4, '.', ''),
                ])->save();

                $description = "Internal Fund Transfer: {$source->name} -> {$dest->name}"
                    .($ref !== '' ? " ({$ref})" : '');

                $journal = $this->ledger->post(
                    tenantId: $tenant->id,
                    branchId: $branch->id,
                    actorId: $actor->id,
                    sourceType: 'CASH_BANK_TRANSFER',
                    sourceId: $source->id,
                    description: $description,
                    lines: [
                        ['coa_id' => $dest->coa_id, 'debit' => $amount, 'memo' => "Transfer in from {$source->name}"],
                        ['coa_id' => $source->coa_id, 'credit' => $amount, 'memo' => "Transfer out to {$dest->name}"],
                    ],
                    postingDate: $transferDate,
                    defaultCostCenterId: isset($data['cost_center_id']) && $data['cost_center_id'] !== '' ? (string) $data['cost_center_id'] : null,
                    defaultDepartmentId: isset($data['department_id']) && $data['department_id'] !== '' ? (string) $data['department_id'] : null,
                    defaultProjectId: isset($data['project_id']) && $data['project_id'] !== '' ? (string) $data['project_id'] : null,
                );

                $this->auditLogger->logTenantEvent(
                    tenantId: $tenant->id,
                    branchId: $branch->id,
                    actorId: $actor->id,
                    eventType: 'CASH_BANK_INTERNAL_TRANSFER',
                    targetType: 'cash_bank_account',
                    targetId: $source->id,
                    auditMetadata: [
                        'source_account_id' => $source->id,
                        'source_account_name' => $source->name,
                        'destination_account_id' => $dest->id,
                        'destination_account_name' => $dest->name,
                        'amount' => $amount,
                        'reference' => $ref !== '' ? $ref : null,
                        'notes' => $notes,
                        'journal_id' => $journal->id,
                        'journal_number' => $journal->journal_number,
                    ],
                    ipAddress: $ipAddress,
                );

                return [
                    'ok' => true,
                    'journal' => $journal,
                    'source_account' => $source->fresh(['branch', 'account']),
                    'destination_account' => $dest->fresh(['branch', 'account']),
                ];
            });

            return $result;
        } catch (DomainBlockException $e) {
            return ['ok' => false, 'status' => $e->httpStatus, 'block' => $e->payload];
        }
    }
}
