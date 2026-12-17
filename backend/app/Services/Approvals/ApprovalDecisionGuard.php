<?php

declare(strict_types=1);

namespace App\Services\Approvals;

use App\Data\StructuredBlockPayload;
use App\Enums\RuleCode;
use App\Enums\SecurityErrorCode;
use App\Models\ApprovalItem;
use App\Models\DeputyAssignment;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Rbac\BranchRoleDirectoryService;
use App\Services\Security\PinSecurityService;
use App\Services\Sod\SodRuleEngine;
use Symfony\Component\HttpFoundation\Response;

/**
 * Validates optimistic version lock, actor authority, Deputy COI/restrictions,
 * self-approval / Single-Owner Override, and high-risk Period Reopen gates.
 */
final class ApprovalDecisionGuard
{
    public function __construct(
        private readonly SodRuleEngine $sodEngine,
        private readonly SingleOwnerOverrideValidator $overrideValidator,
        private readonly PinSecurityService $pinSecurity,
        private readonly BranchRoleDirectoryService $roleDirectory,
    ) {}

    /**
     * @return array{ok: false, status: int, block: StructuredBlockPayload}|null
     */
    public function checkVersionConflict(ApprovalItem $item, ?int $expectedVersion): ?array
    {
        if (($expectedVersion !== null && (int) $item->version !== $expectedVersion) || ! in_array($item->status, ['PENDING', 'ESCALATED'], true)) {
            $item->loadMissing('decider');

            return [
                'ok' => false,
                'status' => Response::HTTP_CONFLICT,
                'block' => $this->sodEngine->approvalStateConflict(
                    currentStatus: $item->status,
                    decidedByName: $item->decider?->full_name ?? 'System',
                    decidedAt: $item->decided_at?->toIso8601String() ?? $item->updated_at?->toIso8601String(),
                ),
            ];
        }

        return null;
    }

    /**
     * @return array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}|null
     */
    public function validateAuthority(
        User $actor,
        ApprovalItem $item,
        bool $isTa,
        ?DeputyAssignment $deputy,
        bool $isBm,
    ): ?array {
        if (! $isTa && $deputy === null && ! $isBm) {
            return $this->error(Response::HTTP_FORBIDDEN, 'APPROVAL_PERMISSION_REQUIRED', 'Only Branch Managers, Tenant Admins, or active Deputy Approvers can decide on approvals.');
        }

        if ($isBm && $deputy === null && $actor->branch_id !== $item->branch_id) {
            return $this->forbiddenBlock($this->sodEngine->branchContextMismatch((string) $actor->branch_id, $item->branch_id));
        }

        if ((int) $item->tier_level === 2 && ! $isTa && $deputy === null) {
            return $this->error(Response::HTTP_FORBIDDEN, 'ESCALATED_TO_TENANT_ADMIN', 'This item has been escalated to Tenant Admin / Deputy level.');
        }

        if ($deputy !== null) {
            if ($item->is_payroll_final && (! $deputy->grant_payroll_final || in_array($item->payroll_sub_batch, ['EXECUTIVE', 'OWNER'], true))) {
                return $this->forbiddenBlock(new StructuredBlockPayload(
                    ruleCode: RuleCode::DEPUTY_CONFLICT_OF_INTEREST,
                    responseCategory: RuleCode::DEPUTY_CONFLICT_OF_INTEREST->category(),
                    i18nKey: 'sod.error.deputy_payroll_restricted',
                    userMessage: 'Deputy Approver is blocked from Executive/Owner payroll sub-batches or ungranted payroll finalization.',
                    nextStepActor: 'TENANT_ADMIN',
                    auditMetadata: [
                        'deputy_assignment_id' => $deputy->id,
                        'payroll_sub_batch' => $item->payroll_sub_batch,
                    ],
                ));
            }

            if ((int) $item->tier_level === 2 || ! $isBm) {
                $coiBlock = $this->sodEngine->deputyConflictGuard(
                    deputy: $deputy,
                    makerUserId: $item->maker_user_id,
                    transactionBranchId: $item->branch_id,
                    deputyHomeBranchId: $actor->branch_id,
                );
                if ($coiBlock !== null) {
                    return $this->forbiddenBlock($coiBlock);
                }
            }
        }

        return null;
    }

    /**
     * @return array{ok: false, status: int, block: StructuredBlockPayload}|null
     */
    public function checkRejectSelfAction(ApprovalItem $item, User $actor): ?array
    {
        $selfBlock = $this->sodEngine->selfApprovalGuard($item->maker_user_id, $actor->id);

        return $selfBlock !== null ? $this->forbiddenBlock($selfBlock) : null;
    }

    /**
     * @param  array<string, mixed>  $input
     * @return array{ok: true, single_owner_override: bool}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function validateSelfApproval(
        Tenant $tenant,
        User $actor,
        ApprovalItem $item,
        bool $isTa,
        float $amount,
        float $hardCap,
        array $input,
    ): array {
        if ($item->maker_user_id !== $actor->id) {
            return ['ok' => true, 'single_owner_override' => false];
        }

        if ($item->is_payroll_final) {
            $activeAdminsCount = $isTa ? $this->roleDirectory->countActiveTenantAdmins($tenant->id) : 0;

            if (in_array($item->payroll_sub_batch, ['OWNER', 'EXECUTIVE'], true) && $isTa && $activeAdminsCount < 2) {
                return ['ok' => true, 'single_owner_override' => false];
            }

            return $this->forbiddenBlock(new StructuredBlockPayload(
                ruleCode: SecurityErrorCode::PAYROLL_SELF_ACTION_BLOCKED,
                responseCategory: 'BLOCK',
                i18nKey: 'security.error.payroll_self_action_blocked',
                userMessage: $item->payroll_sub_batch === 'OWNER'
                    ? 'Multi-Admin policy: a Co-Admin must approve Owner Payroll sub-batches.'
                    : 'Payroll self-approval is strictly blocked.',
                nextStepActor: $activeAdminsCount >= 2 ? 'CO_ADMIN' : 'TENANT_ADMIN',
                auditMetadata: [
                    'approval_item_id' => $item->id,
                    'payroll_sub_batch' => $item->payroll_sub_batch,
                ],
            ));
        }

        $overrideCheck = $this->overrideValidator->validate($tenant, $actor, $item, $isTa, $amount, $hardCap, $input);

        return $overrideCheck['ok']
            ? ['ok' => true, 'single_owner_override' => true]
            : $overrideCheck;
    }

    /**
     * @param  array<string, mixed>  $input
     * @return array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}|null
     */
    public function validatePeriodReopenGate(
        Tenant $tenant,
        User $actor,
        ApprovalItem $item,
        bool $isTa,
        bool $singleOwnerOverrideUsed,
        array $input,
    ): ?array {
        if (! $item->is_period_reopen && strtoupper((string) $item->subject_type) !== 'PERIOD_REOPEN') {
            return null;
        }

        if (! $isTa) {
            return $this->error(Response::HTTP_FORBIDDEN, 'TENANT_ADMIN_REQUIRED', 'Accounting Period Reopen requires Tenant Admin authorization with Online PIN.');
        }

        if ($mfaBlock = $this->sodEngine->mfaRequiredGuard($actor, 'Accounting Period Reopen')) {
            return $this->forbiddenBlock($mfaBlock);
        }

        if ($coolingBlock = $this->sodEngine->pinCoolingGuard($tenant, 'Accounting Period Reopen')) {
            return $this->forbiddenBlock($coolingBlock);
        }

        if ($this->roleDirectory->countActiveTenantAdmins($tenant->id) < 2) {
            if ($auditorBlock = $this->sodEngine->auditorEmailGuard($tenant, 'Accounting Period Reopen')) {
                return $this->forbiddenBlock($auditorBlock);
            }
        }

        if (! $singleOwnerOverrideUsed) {
            $pinCheck = $this->pinSecurity->verifyOnlinePin($actor, (string) ($input['online_pin'] ?? ''));
            if (! $pinCheck['ok']) {
                return $this->error(
                    Response::HTTP_UNPROCESSABLE_ENTITY,
                    (string) ($pinCheck['code'] ?? 'INVALID_ONLINE_PIN'),
                    (string) ($pinCheck['message'] ?? 'Valid Tenant Admin Online PIN is required for Accounting Period Reopen.'),
                );
            }
        }

        return null;
    }

    /**
     * @param  array<string, mixed>|null  $settlement
     * @return array{ok: false, status: int, block: StructuredBlockPayload}|null
     */
    public function validateDeputySettlement(ApprovalItem $item, ?DeputyAssignment $deputy, ?array $settlement): ?array
    {
        $type = strtoupper((string) $item->subject_type);
        if (($settlement !== null || ApprovalRuleRegistry::requiresDeputyBankSettlementGrant($type)) && $deputy !== null && ! $deputy->grant_bank_settlement) {
            return $this->forbiddenBlock(new StructuredBlockPayload(
                ruleCode: RuleCode::DEPUTY_CONFLICT_OF_INTEREST,
                responseCategory: RuleCode::DEPUTY_CONFLICT_OF_INTEREST->category(),
                i18nKey: 'sod.error.deputy_bank_settlement_locked',
                userMessage: 'Cash/Bank settlement execution is locked for Deputy Approvers unless explicitly granted by the Tenant Admin.',
                nextStepActor: 'TENANT_ADMIN',
            ));
        }

        return null;
    }

    /**
     * @return array{ok: false, status: int, block: StructuredBlockPayload}
     */
    private function forbiddenBlock(StructuredBlockPayload $block): array
    {
        return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $block];
    }

    /**
     * @return array{ok: false, status: int, error: string, message: string}
     */
    private function error(int $status, string $code, string $message): array
    {
        return ['ok' => false, 'status' => $status, 'error' => $code, 'message' => $message];
    }
}
