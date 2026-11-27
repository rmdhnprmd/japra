<?php

declare(strict_types=1);

namespace App\Actions\Hr;

use App\Data\StructuredBlockPayload;
use App\Enums\SecurityAuditEventType;
use App\Models\Employee;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Notifications\NotificationDispatcher;
use App\Services\Security\PasswordPolicy;
use App\Services\Security\PinSecurityService;
use App\Services\SecurityAuditLogger;
use App\Services\Sod\SodRuleEngine;
use App\Services\Workspace\MemberGuardService;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Symfony\Component\HttpFoundation\Response;

/**
 * Resets password and/or 6-digit POS PIN for non-email branch staff (Cashier, Warehouse Staff).
 * Enforces BM 6-digit POS PIN or TA Online PIN Step-Up Auth, Force Change on next login,
 * session revocation, and STAFF_CREDENTIAL_RESET_BY_BM audit alert (PRD 17 §2.3, PRD 23 §1).
 */
final class ResetStaffCredentialsAction
{
    public function __construct(
        private readonly PasswordPolicy $passwordPolicy,
        private readonly PinSecurityService $pinSecurity,
        private readonly MemberGuardService $memberGuards,
        private readonly SodRuleEngine $sodEngine,
        private readonly SecurityAuditLogger $auditLogger,
        private readonly NotificationDispatcher $notifications,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, body: array<string, mixed>}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function execute(
        Tenant $tenant,
        User $actor,
        Employee $employee,
        array $data,
        ?string $ipAddress = null,
    ): array {
        $actor->loadMissing('roles');
        $isTa = $actor->isTenantAdmin();
        $isBm = ! $isTa && $actor->hasRole('BRANCH_MANAGER');

        if (! $isTa && ! $isBm) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'error' => 'CREDENTIAL_RESET_FORBIDDEN',
                'message' => 'Only Branch Managers or Tenant Admins can reset non-email staff credentials.',
            ];
        }

        if ($isBm && $actor->branch_id !== $employee->branch_id) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => $this->sodEngine->branchContextMismatch((string) $actor->branch_id, (string) $employee->branch_id),
            ];
        }

        $targetUser = $employee->user_id !== null
            ? User::query()->where('tenant_id', $tenant->id)->find($employee->user_id)
            : null;

        if (! $targetUser instanceof User) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'STAFF_USER_NOT_LINKED',
                'message' => 'This employee does not have an active login account.',
            ];
        }

        if ($targetUser->id === $actor->id) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => $this->sodEngine->selfApprovalGuard($targetUser->id, $actor->id),
            ];
        }

        if ($targetUser->email !== null || $targetUser->staff_id === null) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'NON_EMAIL_STAFF_REQUIRED',
                'message' => 'Credential reset from HR > Staff applies exclusively to non-email field staff (Direct Staff ID accounts).',
            ];
        }

        if ($isBm) {
            $bmPin = trim((string) ($data['bm_pos_pin'] ?? ''));
            if ($bmPin === '' || empty($actor->pos_pin_hash) || ! Hash::check($bmPin, (string) $actor->pos_pin_hash)) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'INVALID_POS_PIN',
                    'message' => 'Valid 6-digit Branch Manager POS PIN step-up verification is required.',
                ];
            }
        } else {
            $pinCheck = $this->pinSecurity->verifyOnlinePin($actor, trim((string) ($data['online_pin'] ?? '')));
            if (! $pinCheck['ok']) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => (string) ($pinCheck['code'] ?? 'INVALID_ONLINE_PIN'),
                    'message' => (string) ($pinCheck['message'] ?? 'Valid Tenant Admin Online PIN is required.'),
                ];
            }
        }

        $newPassword = isset($data['new_password']) && trim((string) $data['new_password']) !== ''
            ? trim((string) $data['new_password'])
            : null;
        $newPosPin = isset($data['new_pos_pin']) && trim((string) $data['new_pos_pin']) !== ''
            ? trim((string) $data['new_pos_pin'])
            : null;

        if ($newPassword === null && $newPosPin === null) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'CREDENTIAL_VALUE_REQUIRED',
                'message' => 'Provide a new password and/or a new 6-digit POS PIN.',
            ];
        }

        if ($newPassword !== null && ($pwErr = $this->passwordPolicy->validate($newPassword, false))) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => $pwErr['code'],
                'message' => $pwErr['message'],
            ];
        }

        if ($newPosPin !== null && $this->pinSecurity->isWeakPin($newPosPin)) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'WEAK_PIN_REJECTED',
                'message' => 'Weak 6-digit POS PINs are prohibited.',
            ];
        }

        $revokedCount = 0;
        DB::transaction(function () use ($tenant, $actor, $employee, $targetUser, $newPassword, $newPosPin, $isBm, $ipAddress, &$revokedCount): void {
            $updates = [
                'force_change_credentials' => true,
                'context_version' => (int) $targetUser->context_version + 1,
            ];

            if ($newPassword !== null) {
                $updates['password_hash'] = Hash::make($newPassword);
            }

            if ($newPosPin !== null) {
                $updates = array_merge($updates, $this->pinSecurity->makePosPinAttributes($newPosPin));
                $updates['pin_verifiers_version'] = (int) $targetUser->pin_verifiers_version + 1;
            }

            $revokedCount = (int) DB::table('sessions')->where('user_id', $targetUser->id)->count()
                + (int) DB::table('personal_access_tokens')->where('tokenable_id', $targetUser->id)->count();

            $targetUser->forceFill($updates)->save();
            $this->memberGuards->revokeMemberSessions($targetUser->id);

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $employee->branch_id,
                actorId: $actor->id,
                eventType: SecurityAuditEventType::STAFF_CREDENTIAL_RESET_BY_BM->value,
                targetType: 'user',
                targetId: $targetUser->id,
                auditMetadata: [
                    'employee_id' => $employee->id,
                    'staff_id' => $targetUser->staff_id,
                    'reset_by_role' => $isBm ? 'BRANCH_MANAGER' : 'TENANT_ADMIN',
                    'password_reset' => $newPassword !== null,
                    'pos_pin_reset' => $newPosPin !== null,
                    'force_change_credentials' => true,
                    'revoked_sessions_count' => $revokedCount,
                    'tenant_admin_alerted' => true,
                ],
                ipAddress: $ipAddress,
            );

            $adminIds = $this->notifications->tenantAdminUserIds($tenant->id, $actor->id);
            $this->notifications->notifyUsers($tenant->id, $adminIds, [
                'category' => 'SECURITY',
                'severity' => 'WARNING',
                'title' => "Reset Kredensial Staf: {$targetUser->full_name}",
                'body' => "{$actor->full_name} mereset kredensial staf {$targetUser->full_name} ({$targetUser->staff_id}). Staf wajib mengganti sandi/PIN saat masuk.",
                'branch_id' => $employee->branch_id,
                'action_url' => '/hr/staff',
                'target_type' => 'user',
                'target_id' => $targetUser->id,
                'metadata' => [
                    'scope' => NotificationDispatcher::SCOPE_ROLE,
                    'audit_event_type' => SecurityAuditEventType::STAFF_CREDENTIAL_RESET_BY_BM->value,
                    'employee_id' => $employee->id,
                    'staff_id' => $targetUser->staff_id,
                ],
            ]);
        });

        return [
            'ok' => true,
            'body' => [
                'status' => 'credentials_reset',
                'employee_id' => $employee->id,
                'user_id' => $targetUser->id,
                'staff_id' => $targetUser->staff_id,
                'full_name' => $targetUser->full_name,
                'force_change_credentials' => true,
                'password_updated' => $newPassword !== null,
                'pos_pin_updated' => $newPosPin !== null,
                'revoked_sessions_count' => $revokedCount,
                'pin_verifiers_version' => $targetUser->fresh()->pin_verifiers_version,
                'tenant_admin_alerted' => true,
                'audit_event_type' => SecurityAuditEventType::STAFF_CREDENTIAL_RESET_BY_BM->value,
            ],
        ];
    }
}
