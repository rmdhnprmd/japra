<?php

declare(strict_types=1);

namespace App\Services\Approvals;

use App\Actions\Approvals\SubmitApprovalAction;
use App\Exceptions\DomainBlockException;
use App\Models\ApprovalItem;
use App\Models\PayrollBatch;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Hr\HrAccessService;
use App\Services\Rbac\BranchRoleDirectoryService;
use App\Services\Security\PinSecurityService;
use App\Services\SecurityAuditLogger;
use App\Services\Sod\SodRuleEngine;
use Symfony\Component\HttpFoundation\Response;

/**
 * Handles PAYROLL_FINAL Approval Inbox outcomes for REGULAR_STAFF, EXECUTIVE_OFFICER,
 * and OWNER_PAYROLL (Multi-Admin vs Solo-Admin Strict 256-bit Auditor Challenge vs Solo-Admin Light PIN).
 */
final class PayrollApprovalOutcomeHandler
{
    public function __construct(
        private readonly HrAccessService $hrAccess,
        private readonly BranchRoleDirectoryService $roleDirectory,
        private readonly SodRuleEngine $sodEngine,
        private readonly PinSecurityService $pinSecurity,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $input
     */
    public function handle(
        ApprovalItem $item,
        string $outcome,
        User $actor,
        array $input = [],
        ?string $ipAddress = null,
    ): void {
        if (($item->action_payload['submission_origin'] ?? null) === SubmitApprovalAction::ORIGIN_MANUAL_PUBLIC_API) {
            return;
        }

        $batch = PayrollBatch::query()
            ->where('tenant_id', $item->tenant_id)
            ->lockForUpdate()
            ->find($item->subject_id);

        if (! $batch instanceof PayrollBatch || $batch->status !== 'VERIFIED' || $batch->approval_item_id !== $item->id) {
            return;
        }

        if (in_array($outcome, ['REJECTED', 'REQUEST_CHANGES'], true)) {
            $batch->forceFill(['status' => 'REJECTED'])->save();

            return;
        }

        if ($outcome !== 'APPROVED') {
            return;
        }

        $tenant = Tenant::query()->findOrFail($item->tenant_id);
        $actor->loadMissing('roles');

        // 0. Prevent a branch verifier/checker from self-approving the same payroll batch as Deputy
        if ($batch->verified_by !== null && $batch->verified_by === $actor->id) {
            throw new DomainBlockException(
                $this->sodEngine->selfApprovalGuard($batch->verified_by, $actor->id),
                Response::HTTP_FORBIDDEN,
            );
        }

        // 1. Strict anti-self-action check for employee lines inside the payroll batch
        $actorInBatch = $batch->items()
            ->whereHas('employee', static fn ($q) => $q->where('user_id', $actor->id))
            ->exists();

        $activeAdminsCount = $this->roleDirectory->countActiveTenantAdmins($tenant->id);

        if ($actorInBatch) {
            if ($batch->batch_scope !== 'OWNER_PAYROLL' || $activeAdminsCount >= 2) {
                throw new DomainBlockException(
                    $this->hrAccess->payrollSelfActionBlocked(
                        $batch->batch_scope === 'OWNER_PAYROLL'
                            ? 'Multi-Admin policy: another Co-Admin must approve your Owner Payroll sub-batch.'
                            : 'You are strictly blocked from approving a payroll sub-batch containing your own salary.',
                        ['payroll_batch_id' => $batch->id, 'actor_id' => $actor->id],
                    ),
                    Response::HTTP_FORBIDDEN,
                );
            }
        }

        // 2. Owner Payroll Solo-Admin Routing (Strict 256-bit Auditor Oversight vs Light PIN + Verified Auditor Email)
        if ($batch->batch_scope === 'OWNER_PAYROLL' && $activeAdminsCount < 2) {
            if ($auditorBlock = $this->sodEngine->auditorEmailGuard($tenant, 'Owner Payroll Finalization')) {
                throw new DomainBlockException($auditorBlock, Response::HTTP_FORBIDDEN);
            }

            if ($tenant->sod_profile === 'STRICT') {
                $rawToken = bin2hex(random_bytes(32)); // 256-bit cryptographic challenge
                $expiresAt = now()->addHours(24);

                $batch->forceFill([
                    'status' => 'AWAITING_AUDITOR_SIGN_OFF',
                    'requires_auditor_oversight' => true,
                    'auditor_challenge_hash' => hash('sha256', $rawToken),
                    'auditor_challenge_expires_at' => $expiresAt,
                    'auditor_challenge_consumed_at' => null,
                    'approved_by' => $actor->id,
                    'approved_at' => now(),
                ])->save();

                $actionPayload = is_array($item->action_payload) ? $item->action_payload : [];
                $actionPayload['requires_auditor_oversight'] = true;
                $actionPayload['auditor_challenge_expires_at'] = $expiresAt->toIso8601String();
                if (app()->environment(['local', 'testing'])) {
                    $actionPayload['dev_auditor_token'] = $rawToken;
                }
                $item->forceFill(['action_payload' => $actionPayload])->save();

                $this->auditLogger->logTenantEvent(
                    tenantId: $tenant->id,
                    branchId: $batch->branch_id,
                    actorId: $actor->id,
                    eventType: 'OWNER_PAYROLL_CHALLENGE_ISSUED',
                    targetType: 'payroll_batch',
                    targetId: $batch->id,
                    auditMetadata: [
                        'batch_number' => $batch->batch_number,
                        'auditor_email' => $tenant->auditor_email,
                        'expires_at' => $expiresAt->toIso8601String(),
                    ],
                    ipAddress: $ipAddress,
                );

                return;
            }

            // Solo-Admin Light Profile: require 6-digit TA Online PIN + verified Auditor Email notification
            $pinCheck = $this->pinSecurity->verifyOnlinePin($actor, trim((string) ($input['online_pin'] ?? '')));
            if (! $pinCheck['ok']) {
                throw new \InvalidArgumentException((string) ($pinCheck['message'] ?? 'Valid Tenant Admin Online PIN is required for Light Owner Payroll approval.'));
            }

            $batch->forceFill([
                'status' => 'APPROVED_FOR_DISBURSEMENT',
                'requires_auditor_oversight' => false,
                'approved_by' => $actor->id,
                'approved_at' => now(),
            ])->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $batch->branch_id,
                actorId: $actor->id,
                eventType: 'OWNER_SELF_PAYROLL_APPROVED',
                targetType: 'payroll_batch',
                targetId: $batch->id,
                auditMetadata: [
                    'audit_marker' => 'Owner self-payroll approved',
                    'auditor_email_notified' => $tenant->auditor_email,
                ],
                ipAddress: $ipAddress,
            );

            return;
        }

        // 3. Regular Staff, Executive Officer, and Multi-Admin Co-Admin Owner Payroll
        $batch->forceFill([
            'status' => 'APPROVED_FOR_DISBURSEMENT',
            'approved_by' => $actor->id,
            'approved_at' => now(),
        ])->save();
    }
}
