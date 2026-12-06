<?php

declare(strict_types=1);

namespace App\Actions\Finance;

use App\Models\Branch;
use App\Models\ChartOfAccount;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\CoaUsageChecker;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Manages Chart of Account edits, archive/reactivate lifecycle, and safe hard-delete
 * for unused custom accounts while enforcing system-account and usage immutability rules.
 */
final class ManageCoaLifecycleAction
{
    public function __construct(
        private readonly CoaUsageChecker $usageChecker,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, account: ChartOfAccount, is_used: bool}|array{ok: false, status: int, error: string, message: string}
     */
    public function updateAccount(
        Tenant $tenant,
        User $actor,
        ChartOfAccount $account,
        array $data,
        ?string $ipAddress = null,
    ): array {
        if ($account->is_system_account) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'COA_SYSTEM_LOCKED',
                'message' => 'System accounts cannot be modified.',
            ];
        }

        $newCode = array_key_exists('code', $data) ? strtoupper(trim((string) $data['code'])) : $account->code;
        $newName = array_key_exists('name', $data) ? trim((string) $data['name']) : $account->name;
        $newType = array_key_exists('account_type', $data)
            ? strtoupper((string) $data['account_type'])
            : strtoupper((string) $account->account_type);
        $newBranchId = array_key_exists('branch_id', $data)
            ? ($data['branch_id'] !== null && $data['branch_id'] !== '' ? (string) $data['branch_id'] : null)
            : $account->branch_id;
        $newClearing = array_key_exists('is_interbranch_clearing', $data)
            ? (bool) $data['is_interbranch_clearing']
            : (bool) $account->is_interbranch_clearing;

        if ($newBranchId !== null && $newBranchId !== $account->branch_id) {
            $branchExists = Branch::query()
                ->where('tenant_id', $tenant->id)
                ->where('id', $newBranchId)
                ->exists();
            if (! $branchExists) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'INVALID_BRANCH',
                    'message' => 'Selected branch was not found in this workspace.',
                ];
            }
        }

        return DB::transaction(function () use (
            $tenant,
            $actor,
            $account,
            $newCode,
            $newName,
            $newType,
            $newBranchId,
            $newClearing,
            $ipAddress,
        ): array {
            $locked = ChartOfAccount::query()
                ->where('tenant_id', $tenant->id)
                ->lockForUpdate()
                ->find($account->id);

            if (! $locked instanceof ChartOfAccount) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_NOT_FOUND,
                    'error' => 'COA_NOT_FOUND',
                    'message' => 'Chart of Account not found.',
                ];
            }

            $isUsed = $this->usageChecker->isUsed($tenant->id, $locked->id);
            $structuralChange = $newCode !== $locked->code
                || $newType !== strtoupper((string) $locked->account_type)
                || $newBranchId !== $locked->branch_id
                || $newClearing !== (bool) $locked->is_interbranch_clearing;

            if ($isUsed && $structuralChange) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'COA_USED_RESTRICTED_EDIT',
                    'message' => 'Account is already used in transactions; only the account name can be edited.',
                ];
            }

            if (! $isUsed && $newCode !== $locked->code) {
                $duplicate = ChartOfAccount::query()
                    ->where('tenant_id', $tenant->id)
                    ->where('code', $newCode)
                    ->where('id', '!=', $locked->id)
                    ->exists();
                if ($duplicate) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                        'error' => 'COA_CODE_ALREADY_EXISTS',
                        'message' => "Account code [{$newCode}] already exists in this workspace.",
                    ];
                }
            }

            $before = [
                'code' => $locked->code,
                'name' => $locked->name,
                'account_type' => $locked->account_type,
                'branch_id' => $locked->branch_id,
                'is_interbranch_clearing' => (bool) $locked->is_interbranch_clearing,
            ];

            $locked->forceFill([
                'code' => $isUsed ? $locked->code : $newCode,
                'name' => $newName,
                'account_type' => $isUsed ? $locked->account_type : $newType,
                'branch_id' => $isUsed ? $locked->branch_id : $newBranchId,
                'is_interbranch_clearing' => $isUsed ? (bool) $locked->is_interbranch_clearing : $newClearing,
            ])->save();

            $after = [
                'code' => $locked->code,
                'name' => $locked->name,
                'account_type' => $locked->account_type,
                'branch_id' => $locked->branch_id,
                'is_interbranch_clearing' => (bool) $locked->is_interbranch_clearing,
            ];

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $locked->branch_id,
                actorId: $actor->id,
                eventType: 'COA_ACCOUNT_UPDATED',
                targetType: 'chart_of_account',
                targetId: $locked->id,
                auditMetadata: ['before' => $before, 'after' => $after, 'is_used' => $isUsed],
                ipAddress: $ipAddress,
            );

            return ['ok' => true, 'account' => $locked, 'is_used' => $isUsed];
        });
    }

    /**
     * @return array{ok: true, account: ChartOfAccount, is_used: bool}|array{ok: false, status: int, error: string, message: string}
     */
    public function updateStatus(
        Tenant $tenant,
        User $actor,
        ChartOfAccount $account,
        bool $isActive,
        ?string $ipAddress = null,
    ): array {
        if ($account->is_system_account) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'COA_SYSTEM_LOCKED',
                'message' => 'System accounts cannot be archived.',
            ];
        }

        $updated = DB::transaction(function () use ($tenant, $actor, $account, $isActive, $ipAddress): ChartOfAccount {
            $previous = (bool) $account->is_active;
            $account->forceFill(['is_active' => $isActive])->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $account->branch_id,
                actorId: $actor->id,
                eventType: $isActive ? 'COA_ACCOUNT_REACTIVATED' : 'COA_ACCOUNT_DEACTIVATED',
                targetType: 'chart_of_account',
                targetId: $account->id,
                auditMetadata: [
                    'code' => $account->code,
                    'name' => $account->name,
                    'before_is_active' => $previous,
                    'after_is_active' => $isActive,
                ],
                ipAddress: $ipAddress,
            );

            return $account;
        });

        return [
            'ok' => true,
            'account' => $updated,
            'is_used' => $this->usageChecker->isUsed($tenant->id, $updated->id),
        ];
    }

    /**
     * @return array{ok: true, deleted_id: string}|array{ok: false, status: int, error: string, message: string}
     */
    public function deleteAccount(
        Tenant $tenant,
        User $actor,
        ChartOfAccount $account,
        ?string $ipAddress = null,
    ): array {
        if ($account->is_system_account) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'COA_SYSTEM_LOCKED',
                'message' => 'System accounts cannot be deleted.',
            ];
        }

        return DB::transaction(function () use ($tenant, $actor, $account, $ipAddress): array {
            $locked = ChartOfAccount::query()
                ->where('tenant_id', $tenant->id)
                ->lockForUpdate()
                ->find($account->id);

            if (! $locked instanceof ChartOfAccount) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_NOT_FOUND,
                    'error' => 'COA_NOT_FOUND',
                    'message' => 'Chart of Account not found.',
                ];
            }

            if ($this->usageChecker->isUsed($tenant->id, $locked->id)) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'COA_ACCOUNT_IN_USE',
                    'message' => 'Account is already used in transactions or linked records. Archive it instead.',
                ];
            }

            $deletedId = $locked->id;
            $snapshot = [
                'code' => $locked->code,
                'name' => $locked->name,
                'account_type' => $locked->account_type,
                'branch_id' => $locked->branch_id,
            ];

            $locked->delete();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $snapshot['branch_id'],
                actorId: $actor->id,
                eventType: 'COA_ACCOUNT_DELETED',
                targetType: 'chart_of_account',
                targetId: $deletedId,
                auditMetadata: $snapshot,
                ipAddress: $ipAddress,
            );

            return ['ok' => true, 'deleted_id' => $deletedId];
        });
    }
}
