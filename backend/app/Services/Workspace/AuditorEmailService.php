<?php

declare(strict_types=1);

namespace App\Services\Workspace;

use App\Mail\AuditorRotationNoticeMail;
use App\Mail\AuditorVerificationMail;
use App\Models\Tenant;
use App\Models\User;
use App\Services\SecurityAuditLogger;
use App\Services\Sod\HighRiskActionGate;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\URL;
use Symfony\Component\HttpFoundation\Response;

/**
 * Manages Auditor Email registration, 6-digit verification, and 72-hour protected rotation (PRD 16 §2.2).
 */
final class AuditorEmailService
{
    public function __construct(
        private readonly HighRiskActionGate $highRiskGate,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    public function isRotationMatured(Tenant $tenant): bool
    {
        $rotationEffective = $tenant->auditor_rotation_effective_at;

        return $tenant->auditor_email_status === 'ROTATION_PENDING'
            && $tenant->auditor_pending_email !== null
            && $rotationEffective !== null
            && $rotationEffective->isPast();
    }

    /**
     * @param  array<string, mixed>  $validated
     * @return array{ok: true, body: array<string, mixed>}|array{ok: false, http_status?: int, body?: array<string, mixed>, response?: JsonResponse}
     */
    public function registerOrRotate(Tenant $tenant, User $actor, array $validated, ?string $ipAddress = null): array
    {
        $newEmail = strtolower(trim((string) $validated['auditor_email']));
        if ($actor->email !== null && strtolower($actor->email) === $newEmail) {
            return $this->error(
                'AUDITOR_EMAIL_MUST_BE_INDEPENDENT',
                'Auditor Email must be different from the primary Tenant Admin login email.',
            );
        }

        $verificationCode = str_pad((string) random_int(100000, 999999), 6, '0', STR_PAD_LEFT);
        $isRotation = $tenant->auditor_email !== null
            && in_array($tenant->auditor_email_status, ['VERIFIED', 'ROTATION_PENDING'], true);

        if ($isRotation) {
            return $this->initiateRotation($tenant, $actor, $newEmail, (string) ($validated['online_pin'] ?? ''), $verificationCode, $ipAddress);
        }

        return $this->registerInitial($tenant, $actor, $newEmail, $verificationCode, $ipAddress);
    }

    /**
     * @return array{ok: true, body: array<string, mixed>}|array{ok: false, http_status: int, body: array<string, mixed>}
     */
    public function verify(Tenant $tenant, User $actor, string $code, ?string $ipAddress = null): array
    {
        return $this->completeVerification(
            tenant: $tenant,
            actorId: $actor->id,
            code: $code,
            channel: 'workspace_controls_code',
            ipAddress: $ipAddress,
        );
    }

    /**
     * Completes Auditor Email verification via an HMAC-signed email confirmation link (L2-WKS-01).
     *
     * @return array{ok: true, body: array<string, mixed>}|array{ok: false, http_status: int, body: array<string, mixed>}
     */
    public function verifyBySignedLink(Tenant $tenant, string $code, ?string $ipAddress = null): array
    {
        return $this->completeVerification(
            tenant: $tenant,
            actorId: null,
            code: $code,
            channel: 'signed_email_link',
            ipAddress: $ipAddress,
        );
    }

    /**
     * @return array{ok: true, body: array<string, mixed>}|array{ok: false, http_status: int, body: array<string, mixed>}
     */
    private function completeVerification(
        Tenant $tenant,
        ?string $actorId,
        string $code,
        string $channel,
        ?string $ipAddress,
    ): array {
        if (! in_array($tenant->auditor_email_status, ['PENDING_VERIFICATION', 'ROTATION_PENDING'], true)) {
            return $this->error(
                'NO_PENDING_AUDITOR_VERIFICATION',
                'There is no pending Auditor Email verification or rotation.',
            );
        }

        if ($tenant->auditor_verification_expires_at !== null && $tenant->auditor_verification_expires_at->isPast()) {
            return $this->error(
                'VERIFICATION_CODE_EXPIRED',
                'Verification code has expired. Request a new verification code.',
            );
        }

        if (
            empty($tenant->auditor_verification_code_hash)
            || ! Hash::check($code, (string) $tenant->auditor_verification_code_hash)
        ) {
            return $this->error(
                'INVALID_VERIFICATION_CODE',
                'Incorrect 6-digit verification code.',
            );
        }

        $wasRotation = $tenant->auditor_email_status === 'ROTATION_PENDING';
        $finalEmail = $wasRotation && $tenant->auditor_pending_email !== null
            ? $tenant->auditor_pending_email
            : $tenant->auditor_email;

        DB::connection('pgsql_write')->transaction(function () use ($tenant, $actorId, $wasRotation, $finalEmail, $channel, $ipAddress): void {
            $tenant->forceFill([
                'auditor_email' => $finalEmail,
                'auditor_email_status' => 'VERIFIED',
                'auditor_email_verified_at' => now(),
                'auditor_pending_email' => null,
                'auditor_rotation_effective_at' => null,
                'auditor_verification_code_hash' => null,
                'auditor_verification_expires_at' => null,
            ])->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: null,
                actorId: $actorId,
                eventType: $wasRotation ? 'AUDITOR_EMAIL_ROTATION_COMPLETED' : 'AUDITOR_EMAIL_VERIFIED',
                ruleCode: null,
                targetType: 'tenant',
                targetId: $tenant->id,
                auditMetadata: [
                    'auditor_email' => $finalEmail,
                    'verification_channel' => $channel,
                ],
                ipAddress: $ipAddress,
            );
        });

        return [
            'ok' => true,
            'body' => [
                'auditor_email' => $tenant->auditor_email,
                'auditor_email_status' => $tenant->auditor_email_status,
                'auditor_email_verified_at' => $tenant->auditor_email_verified_at?->toIso8601String(),
            ],
        ];
    }

    /**
     * @return array{ok: true, body: array<string, mixed>}|array{ok: false, http_status: int, body: array<string, mixed>}
     */
    public function cancelRotation(Tenant $tenant, User $actor, ?string $ipAddress = null): array
    {
        if ($tenant->auditor_email_status !== 'ROTATION_PENDING') {
            return $this->error(
                'NO_PENDING_ROTATION',
                'There is no pending Auditor Email rotation to cancel.',
            );
        }

        $cancelledEmail = $tenant->auditor_pending_email;

        DB::transaction(function () use ($tenant, $actor, $cancelledEmail, $ipAddress): void {
            $tenant->forceFill([
                'auditor_email_status' => 'VERIFIED',
                'auditor_pending_email' => null,
                'auditor_rotation_effective_at' => null,
                'auditor_verification_code_hash' => null,
                'auditor_verification_expires_at' => null,
            ])->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: null,
                actorId: $actor->id,
                eventType: 'AUDITOR_EMAIL_ROTATION_CANCELLED',
                ruleCode: null,
                targetType: 'tenant',
                targetId: $tenant->id,
                auditMetadata: [
                    'kept_auditor_email' => $tenant->auditor_email,
                    'cancelled_pending_email' => $cancelledEmail,
                ],
                ipAddress: $ipAddress,
            );
        });

        return [
            'ok' => true,
            'body' => [
                'auditor_email' => $tenant->auditor_email,
                'auditor_email_status' => $tenant->auditor_email_status,
            ],
        ];
    }

    /**
     * @return array{ok: true, body: array<string, mixed>}|array{ok: false, response: JsonResponse}
     */
    private function initiateRotation(
        Tenant $tenant,
        User $actor,
        string $newEmail,
        string $onlinePin,
        string $verificationCode,
        ?string $ipAddress,
    ): array {
        $blocked = $this->highRiskGate->verify(
            tenant: $tenant,
            actor: $actor,
            actionName: 'Rotating Verified Auditor Email',
            onlinePin: $onlinePin,
            targetType: 'tenant',
            targetId: $tenant->id,
            ipAddress: $ipAddress,
            requireAuditorEmail: false,
            pinFallbackMessage: 'Valid Tenant Admin Online PIN is required to rotate a verified Auditor Email.',
        );
        if ($blocked !== null) {
            return ['ok' => false, 'response' => $blocked];
        }

        $currentAuditorEmail = trim((string) ($tenant->auditor_email ?? ''));
        $effectiveAt = now()->addHours(72);

        DB::connection('pgsql_write')->transaction(function () use ($tenant, $actor, $newEmail, $effectiveAt, $verificationCode, $ipAddress): void {
            $tenant->forceFill([
                'auditor_email_status' => 'ROTATION_PENDING',
                'auditor_pending_email' => $newEmail,
                'auditor_rotation_effective_at' => $effectiveAt,
                'auditor_verification_code_hash' => Hash::make($verificationCode),
                'auditor_verification_expires_at' => $effectiveAt,
            ])->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: null,
                actorId: $actor->id,
                eventType: 'AUDITOR_EMAIL_ROTATION_REQUESTED',
                ruleCode: null,
                targetType: 'tenant',
                targetId: $tenant->id,
                auditMetadata: [
                    'old_auditor_email' => $tenant->auditor_email,
                    'pending_auditor_email' => $newEmail,
                    'effective_at' => $effectiveAt->toIso8601String(),
                    'delay_hours' => 72,
                ],
                ipAddress: $ipAddress,
            );
        });

        $tenantName = (string) ($tenant->display_name ?: $tenant->legal_name ?: 'JapraERP Workspace');
        $verificationUrl = URL::temporarySignedRoute(
            'public.workspace.auditor-email.verify',
            $effectiveAt,
            ['tenantId' => $tenant->id, 'code' => $verificationCode],
        );

        Mail::to($newEmail)->send(new AuditorVerificationMail(
            tenantName: $tenantName,
            auditorEmail: $newEmail,
            verificationCode: $verificationCode,
            verificationUrl: $verificationUrl,
            expiresAtIso: $effectiveAt->toIso8601String(),
            mode: 'rotation',
            initiatedByName: (string) $actor->full_name,
        ));

        $notifiedCurrent = false;
        if ($currentAuditorEmail !== '' && strcasecmp($currentAuditorEmail, $newEmail) !== 0) {
            Mail::to($currentAuditorEmail)->send(new AuditorRotationNoticeMail(
                tenantName: $tenantName,
                currentAuditorEmail: $currentAuditorEmail,
                pendingAuditorEmail: $newEmail,
                effectiveAtIso: $effectiveAt->toIso8601String(),
                initiatedByName: (string) $actor->full_name,
            ));
            $notifiedCurrent = true;
        }

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: null,
            actorId: $actor->id,
            eventType: 'AUDITOR_VERIFICATION_EMAIL_DISPATCHED',
            ruleCode: null,
            targetType: 'tenant',
            targetId: $tenant->id,
            auditMetadata: [
                'recipient' => $newEmail,
                'mode' => 'rotation',
                'notified_current_auditor' => $notifiedCurrent ? $currentAuditorEmail : null,
            ],
            ipAddress: $ipAddress,
        );

        $body = [
            'mode' => 'ROTATION_PENDING',
            'auditor_email' => $tenant->auditor_email,
            'auditor_pending_email' => $tenant->auditor_pending_email,
            'auditor_email_status' => $tenant->auditor_email_status,
            'auditor_rotation_effective_at' => $effectiveAt->toIso8601String(),
            'message' => '72-hour security delay initiated. Priority notice sent to the current Auditor Email.',
        ];

        if (app()->environment(['local', 'testing'])) {
            $body['dev_verification_code'] = $verificationCode;
        }

        return ['ok' => true, 'body' => $body];
    }

    /**
     * @return array{ok: true, body: array<string, mixed>}
     */
    private function registerInitial(
        Tenant $tenant,
        User $actor,
        string $newEmail,
        string $verificationCode,
        ?string $ipAddress,
    ): array {
        $expiresAt = now()->addHours(24);

        DB::connection('pgsql_write')->transaction(function () use ($tenant, $actor, $newEmail, $verificationCode, $expiresAt, $ipAddress): void {
            $tenant->forceFill([
                'auditor_email' => $newEmail,
                'auditor_email_status' => 'PENDING_VERIFICATION',
                'auditor_pending_email' => null,
                'auditor_rotation_effective_at' => null,
                'auditor_verification_code_hash' => Hash::make($verificationCode),
                'auditor_verification_expires_at' => $expiresAt,
            ])->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: null,
                actorId: $actor->id,
                eventType: 'AUDITOR_EMAIL_REGISTERED',
                ruleCode: null,
                targetType: 'tenant',
                targetId: $tenant->id,
                auditMetadata: ['auditor_email' => $newEmail],
                ipAddress: $ipAddress,
            );
        });

        $tenantName = (string) ($tenant->display_name ?: $tenant->legal_name ?: 'JapraERP Workspace');
        $verificationUrl = URL::temporarySignedRoute(
            'public.workspace.auditor-email.verify',
            $expiresAt,
            ['tenantId' => $tenant->id, 'code' => $verificationCode],
        );

        Mail::to($newEmail)->send(new AuditorVerificationMail(
            tenantName: $tenantName,
            auditorEmail: $newEmail,
            verificationCode: $verificationCode,
            verificationUrl: $verificationUrl,
            expiresAtIso: $expiresAt->toIso8601String(),
            mode: 'initial',
            initiatedByName: (string) $actor->full_name,
        ));

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: null,
            actorId: $actor->id,
            eventType: 'AUDITOR_VERIFICATION_EMAIL_DISPATCHED',
            ruleCode: null,
            targetType: 'tenant',
            targetId: $tenant->id,
            auditMetadata: [
                'recipient' => $newEmail,
                'mode' => 'initial',
            ],
            ipAddress: $ipAddress,
        );

        $body = [
            'mode' => 'PENDING_VERIFICATION',
            'auditor_email' => $tenant->auditor_email,
            'auditor_email_status' => $tenant->auditor_email_status,
            'message' => 'Verification code dispatched to the Auditor Email address.',
        ];

        if (app()->environment(['local', 'testing'])) {
            $body['dev_verification_code'] = $verificationCode;
        }

        return ['ok' => true, 'body' => $body];
    }

    /**
     * @return array{ok: false, http_status: int, body: array<string, mixed>}
     */
    private function error(string $code, string $message, int $httpStatus = Response::HTTP_UNPROCESSABLE_ENTITY): array
    {
        return [
            'ok' => false,
            'http_status' => $httpStatus,
            'body' => [
                'error' => $code,
                'message' => $message,
            ],
        ];
    }
}
