<?php

declare(strict_types=1);

namespace App\Http\Controllers\Profile;

use App\Http\Controllers\Controller;
use App\Http\Requests\Profile\EnableMfaRequest;
use App\Http\Requests\Profile\ResetMfaRequest;
use App\Http\Requests\Profile\SetupMfaRequest;
use App\Http\Requests\Profile\UpdateAvatarRequest;
use App\Http\Requests\Profile\UpdateContactRequest;
use App\Http\Requests\Profile\UpdateNameRequest;
use App\Http\Requests\Profile\UpdateOnlinePinRequest;
use App\Http\Requests\Profile\UpdatePasswordRequest;
use App\Http\Requests\Profile\UpdatePosPinRequest;
use App\Http\Requests\Profile\UpdateQuickNavRequest;
use App\Http\Requests\Profile\UpdateSignatureRequest;
use App\Models\DeputyAssignment;
use App\Models\User;
use App\Services\Auth\TotpService;
use App\Services\Rbac\DigitalSignaturePolicy;
use App\Services\Security\PasswordPolicy;
use App\Services\Security\PinSecurityService;
use App\Services\Security\ProfileAvatarService;
use App\Services\SecurityAuditLogger;
use App\Services\Sod\SodRuleEngine;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Symfony\Component\HttpFoundation\Response;

/**
 * Self-service Profile > Security endpoints accessible to all authenticated ERP roles
 * (Tenant Admin & 7 back-office branch roles — PRD 02 §5.2 item 6, PRD 16 §2.1, Tech 11 §2.2).
 */
class ProfileSecurityController extends Controller
{
    public function __construct(
        private readonly PinSecurityService $pinSecurity,
        private readonly PasswordPolicy $passwordPolicy,
        private readonly TotpService $totp,
        private readonly SecurityAuditLogger $auditLogger,
        private readonly DigitalSignaturePolicy $signaturePolicy,
        private readonly ProfileAvatarService $avatarService,
        private readonly SodRuleEngine $sodEngine,
    ) {}

    public function updateName(UpdateNameRequest $request): JsonResponse
    {
        $user = $this->actor($request);
        $newName = trim((string) $request->validated('full_name'));
        $previousName = (string) $user->full_name;

        if ($newName !== $previousName) {
            $user->full_name = $newName;
            $user->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $user->tenant_id,
                branchId: $user->branch_id,
                actorId: $user->id,
                eventType: 'PROFILE_NAME_UPDATED',
                targetType: 'user',
                targetId: $user->id,
                auditMetadata: [
                    'previous_full_name' => $previousName,
                    'full_name' => $newName,
                ],
                ipAddress: $request->ip(),
            );
        }

        return response()->json([
            'status' => 'profile_name_updated',
            'full_name' => $user->full_name,
        ]);
    }

    public function updateContact(UpdateContactRequest $request): JsonResponse
    {
        $user = $this->actor($request);
        $validated = $request->validated();

        $previousEmail = $user->email !== null ? strtolower(trim((string) $user->email)) : null;
        $previousPhone = $user->phone_number !== null ? trim((string) $user->phone_number) : null;

        $emailChanged = false;
        $phoneChanged = false;

        if (array_key_exists('email', $validated)) {
            $newEmail = $validated['email'];

            if ($newEmail === null && $previousEmail !== null) {
                return response()->json([
                    'status' => 'error',
                    'code' => 'EMAIL_REQUIRED',
                    'message' => 'Work email cannot be cleared once set.',
                ], Response::HTTP_UNPROCESSABLE_ENTITY);
            }

            if ($newEmail !== null && $newEmail !== $previousEmail) {
                $emailExists = DB::connection('pgsql_auth_lookup')
                    ->table('users')
                    ->select(['id'])
                    ->whereRaw('LOWER(email) = ?', [$newEmail])
                    ->where('id', '!=', $user->id)
                    ->exists();

                if ($emailExists) {
                    return $this->sodEngine->blockResponse(
                        payload: $this->sodEngine->emailGloballyTaken(),
                        httpStatus: Response::HTTP_CONFLICT,
                        actor: $user,
                        targetType: 'user',
                        targetId: $user->id,
                        ipAddress: $request->ip(),
                    );
                }

                $user->email = $newEmail;
                $user->email_verified_at = null;
                $user->context_version = (int) $user->context_version + 1;
                $emailChanged = true;
            }
        }

        if (array_key_exists('phone_number', $validated)) {
            $newPhone = $validated['phone_number'];
            if ($newPhone !== $previousPhone) {
                $user->phone_number = $newPhone;
                $phoneChanged = true;
            }
        }

        if ($emailChanged || $phoneChanged) {
            $user->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $user->tenant_id,
                branchId: $user->branch_id,
                actorId: $user->id,
                eventType: 'PROFILE_CONTACT_UPDATED',
                targetType: 'user',
                targetId: $user->id,
                auditMetadata: [
                    'previous_email' => $emailChanged ? $previousEmail : null,
                    'email' => $emailChanged ? $user->email : null,
                    'previous_phone_number' => $phoneChanged ? $previousPhone : null,
                    'phone_number' => $phoneChanged ? $user->phone_number : null,
                ],
                ipAddress: $request->ip(),
            );
        }

        return response()->json([
            'status' => 'profile_contact_updated',
            'email' => $user->email,
            'phone_number' => $user->phone_number,
        ]);
    }

    public function updateAvatar(UpdateAvatarRequest $request): JsonResponse
    {
        $user = $this->actor($request);
        $normalized = $this->avatarService->normalizeAvatarDataUrl(
            (string) $request->validated('avatar_data_url'),
        );

        if ($normalized === null) {
            return response()->json([
                'status' => 'error',
                'code' => 'INVALID_AVATAR_IMAGE',
                'message' => 'Avatar must be a valid PNG, JPEG, or WEBP image (max 2 MB, at least 16x16px).',
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $now = now();
        $user->avatar_data_url = $normalized;
        $user->avatar_updated_at = $now;
        $user->save();

        $this->auditLogger->logTenantEvent(
            tenantId: $user->tenant_id,
            branchId: $user->branch_id,
            actorId: $user->id,
            eventType: 'AVATAR_UPDATED',
            targetType: 'user',
            targetId: $user->id,
            auditMetadata: ['updated_at' => $now->toIso8601String()],
            ipAddress: $request->ip(),
        );

        return response()->json([
            'status' => 'avatar_updated',
            'has_avatar' => true,
            'avatar_data_url' => $normalized,
            'avatar_updated_at' => $now->toIso8601String(),
        ]);
    }

    public function deleteAvatar(Request $request): JsonResponse
    {
        $user = $this->actor($request);
        $user->avatar_data_url = null;
        $user->avatar_updated_at = null;
        $user->save();

        $this->auditLogger->logTenantEvent(
            tenantId: $user->tenant_id,
            branchId: $user->branch_id,
            actorId: $user->id,
            eventType: 'AVATAR_REMOVED',
            targetType: 'user',
            targetId: $user->id,
            ipAddress: $request->ip(),
        );

        return response()->json([
            'status' => 'avatar_removed',
            'has_avatar' => false,
            'avatar_data_url' => null,
            'avatar_updated_at' => null,
        ]);
    }

    public function updatePassword(UpdatePasswordRequest $request): JsonResponse
    {
        $user = $this->actor($request);
        $user->loadMissing('roles');
        $validated = $request->validated();

        if (! Hash::check($validated['current_password'], (string) $user->password_hash)) {
            return response()->json([
                'status' => 'error',
                'code' => 'INVALID_CURRENT_PASSWORD',
                'message' => 'Current password is incorrect.',
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $newPassword = (string) $validated['new_password'];
        if ($passwordError = $this->passwordPolicy->validate($newPassword, $user->isTenantAdmin())) {
            return response()->json([
                'status' => 'error',
                'code' => $passwordError['code'],
                'message' => $passwordError['message'],
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $user->password_hash = Hash::make($newPassword);
        $user->force_change_credentials = false;
        $user->save();

        $this->auditLogger->logTenantEvent(
            tenantId: $user->tenant_id,
            branchId: $user->branch_id,
            actorId: $user->id,
            eventType: 'PASSWORD_CHANGED',
            targetType: 'user',
            targetId: $user->id,
            ipAddress: $request->ip(),
        );

        return response()->json([
            'status' => 'password_updated',
            'force_change_credentials' => false,
        ]);
    }

    public function updatePosPin(UpdatePosPinRequest $request): JsonResponse
    {
        $user = $this->actor($request);
        $user->loadMissing('roles');
        $validated = $request->validated();

        if (! Hash::check($validated['current_password'], (string) $user->password_hash)) {
            return response()->json([
                'status' => 'error',
                'code' => 'INVALID_CURRENT_PASSWORD',
                'message' => 'Current account password is incorrect.',
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        if ($this->pinSecurity->isWeakPin($validated['new_pos_pin'])) {
            return response()->json([
                'status' => 'error',
                'code' => 'WEAK_PIN_REJECTED',
                'message' => 'Weak 6-digit POS PINs (such as 123456 or repeated digits) are not allowed.',
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $user->forceFill($this->pinSecurity->makePosPinAttributes($validated['new_pos_pin']));
        $user->pin_verifiers_version = (int) $user->pin_verifiers_version + 1;
        $user->force_change_credentials = false;
        $user->save();

        $this->auditLogger->logTenantEvent(
            tenantId: $user->tenant_id,
            branchId: $user->branch_id,
            actorId: $user->id,
            eventType: 'POS_PIN_ROTATED',
            targetType: 'user',
            targetId: $user->id,
            auditMetadata: [
                'pin_verifiers_version' => $user->pin_verifiers_version,
            ],
            ipAddress: $request->ip(),
        );

        return response()->json([
            'status' => 'pos_pin_updated',
            'pin_verifiers_version' => $user->pin_verifiers_version,
        ]);
    }

    public function updateOnlinePin(UpdateOnlinePinRequest $request): JsonResponse
    {
        $user = $this->actor($request);
        $user->loadMissing('roles');

        if (! $user->isTenantAdmin()) {
            return response()->json([
                'status' => 'error',
                'code' => 'TENANT_ADMIN_REQUIRED',
                'message' => 'Online PIN is exclusive to Tenant Admin and Co-Admin accounts.',
            ], Response::HTTP_FORBIDDEN);
        }

        $validated = $request->validated();

        if ($this->pinSecurity->isWeakPin($validated['new_online_pin'])) {
            return response()->json([
                'status' => 'error',
                'code' => 'WEAK_PIN_REJECTED',
                'message' => 'Weak PIN combinations are not permitted.',
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        [, $tenant] = $this->resolveTenant($request);
        $coolingTriggered = false;

        if ($validated['mode'] === 'change') {
            if (empty($validated['current_pin'])) {
                return response()->json([
                    'status' => 'error',
                    'code' => 'CURRENT_PIN_REQUIRED',
                    'message' => 'Current Online PIN is required to change your PIN without triggering the 24-hour cooling period.',
                ], Response::HTTP_UNPROCESSABLE_ENTITY);
            }

            $check = $this->pinSecurity->verifyOnlinePin($user, $validated['current_pin']);
            if (! $check['ok']) {
                return response()->json([
                    'status' => 'error',
                    'code' => $check['code'],
                    'message' => $check['message'],
                    'remaining_attempts' => $check['remaining_attempts'] ?? null,
                ], Response::HTTP_FORBIDDEN);
            }
        } else {
            // Reset mode requires current password and enforces 24-Hour High-Risk Cooling Period (PRD 16 §2.1)
            if (empty($validated['current_password']) || ! Hash::check($validated['current_password'], (string) $user->password_hash)) {
                return response()->json([
                    'status' => 'error',
                    'code' => 'INVALID_CURRENT_PASSWORD',
                    'message' => 'Valid account password is required to reset your Online PIN.',
                ], Response::HTTP_UNPROCESSABLE_ENTITY);
            }

            $tenant->pin_cooling_ends_at = now()->addHours(24);
            $tenant->save();
            $coolingTriggered = true;
        }

        $user->online_pin_hash = Hash::make($validated['new_online_pin']);
        $user->online_pin_failed_attempts = 0;
        $user->online_pin_locked_until = null;
        $user->save();

        $this->auditLogger->logTenantEvent(
            tenantId: $user->tenant_id,
            branchId: null,
            actorId: $user->id,
            eventType: $coolingTriggered ? 'ONLINE_PIN_RESET_COOLING_STARTED' : 'ONLINE_PIN_CHANGED',
            targetType: 'user',
            targetId: $user->id,
            auditMetadata: [
                'mode' => $validated['mode'],
                'pin_cooling_ends_at' => $coolingTriggered ? $tenant->pin_cooling_ends_at?->toIso8601String() : null,
                'notified_auditor_email' => $coolingTriggered && $tenant->auditor_email !== null,
            ],
            ipAddress: $request->ip(),
        );

        return response()->json([
            'status' => $coolingTriggered ? 'online_pin_reset' : 'online_pin_updated',
            'pin_cooling_active' => $tenant->isPinCoolingActive(),
            'pin_cooling_ends_at' => $tenant->pin_cooling_ends_at?->toIso8601String(),
        ]);
    }

    public function setupMfa(SetupMfaRequest $request): JsonResponse
    {
        $user = $this->actor($request);
        $user->loadMissing('roles');
        $validated = $request->validated();

        $wasEnabled = (bool) $user->is_mfa_enabled;
        $stepUpMethod = null;

        if ($wasEnabled) {
            $stepUp = $this->verifyMfaStepUp(
                request: $request,
                user: $user,
                currentPassword: isset($validated['current_password']) ? (string) $validated['current_password'] : null,
                onlinePin: isset($validated['online_pin']) ? (string) $validated['online_pin'] : null,
                action: 'reenroll',
            );

            if (! $stepUp['ok']) {
                return $stepUp['response'];
            }

            $stepUpMethod = $stepUp['method'];

            $this->auditLogger->logTenantEvent(
                tenantId: $user->tenant_id,
                branchId: $user->branch_id,
                actorId: $user->id,
                eventType: 'MFA_REENROLL_INITIATED',
                targetType: 'user',
                targetId: $user->id,
                auditMetadata: ['step_up_method' => $stepUpMethod],
                ipAddress: $request->ip(),
            );
        }

        $secret = $this->totp->generateSecret();
        $recoveryCodes = $this->totp->generateRecoveryCodes();
        $accountLabel = $user->email ?? $user->staff_id ?? $user->id;

        $request->session()->put('profile_mfa_setup', [
            'user_id' => $user->id,
            'secret' => $secret,
            'recovery_codes' => $recoveryCodes,
            'is_reenrollment' => $wasEnabled,
            'step_up_verified_at' => $wasEnabled ? now()->toIso8601String() : null,
            'step_up_method' => $stepUpMethod,
        ]);

        return response()->json([
            'secret' => $secret,
            'otpauth_uri' => $this->totp->buildOtpAuthUri($secret, $accountLabel),
            'recovery_codes' => $recoveryCodes,
        ]);
    }

    public function enableMfa(EnableMfaRequest $request): JsonResponse
    {
        $user = $this->actor($request);
        $validated = $request->validated();

        $pending = $request->session()->get('profile_mfa_setup');
        if (! is_array($pending) || ($pending['user_id'] ?? null) !== $user->id || ! isset($pending['secret'], $pending['recovery_codes'])) {
            return response()->json([
                'status' => 'error',
                'code' => 'MFA_SETUP_SESSION_EXPIRED',
                'message' => 'No active 2FA setup found. Start setup again.',
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $wasEnabled = (bool) $user->is_mfa_enabled;
        if ($wasEnabled) {
            $stepUpAt = $pending['step_up_verified_at'] ?? null;
            if (! is_string($stepUpAt) || $stepUpAt === '' || Carbon::parse($stepUpAt)->addMinutes(10)->isPast()) {
                return response()->json([
                    'status' => 'error',
                    'code' => 'STEP_UP_REAUTH_REQUIRED',
                    'error' => 'STEP_UP_REAUTH_REQUIRED',
                    'message' => 'Step-up credential verification is required or has expired before re-enrolling 2FA.',
                ], Response::HTTP_FORBIDDEN);
            }
        }

        if (! $this->totp->verifyCode((string) $pending['secret'], $validated['code'])) {
            return response()->json([
                'status' => 'error',
                'code' => 'INVALID_MFA_CODE',
                'message' => 'Invalid 6-digit authenticator verification code.',
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $user->is_mfa_enabled = true;
        $user->mfa_secret = (string) $pending['secret'];
        $user->mfa_recovery_codes = $this->totp->hashRecoveryCodes($pending['recovery_codes']);
        $user->save();

        $request->session()->forget('profile_mfa_setup');

        $this->auditLogger->logTenantEvent(
            tenantId: $user->tenant_id,
            branchId: $user->branch_id,
            actorId: $user->id,
            eventType: 'MFA_ENABLED',
            targetType: 'user',
            targetId: $user->id,
            auditMetadata: [
                'is_reenrollment' => $wasEnabled,
                'step_up_method' => $pending['step_up_method'] ?? null,
            ],
            ipAddress: $request->ip(),
        );

        return response()->json([
            'status' => 'mfa_enabled',
            'is_mfa_enabled' => true,
        ]);
    }

    public function resetMfa(ResetMfaRequest $request): JsonResponse
    {
        $user = $this->actor($request);
        $user->loadMissing('roles');
        [, $tenant] = $this->resolveTenant($request);
        $validated = $request->validated();

        if (! $user->is_mfa_enabled) {
            return response()->json([
                'status' => 'error',
                'code' => 'MFA_NOT_ENABLED',
                'message' => '2FA is not currently active on this account.',
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $stepUp = $this->verifyMfaStepUp(
            request: $request,
            user: $user,
            currentPassword: isset($validated['current_password']) ? (string) $validated['current_password'] : null,
            onlinePin: isset($validated['online_pin']) ? (string) $validated['online_pin'] : null,
            action: 'reset',
        );

        if (! $stepUp['ok']) {
            return $stepUp['response'];
        }

        if ($user->isTenantAdmin() && $tenant->status !== 'TRIAL' && $tenant->subscription_tier !== 'TRIAL') {
            return response()->json([
                'status' => 'error',
                'code' => 'MFA_MANDATORY_FOR_PAID_TENANT_ADMIN',
                'error' => 'MFA_MANDATORY_FOR_PAID_TENANT_ADMIN',
                'message' => '2FA cannot be disabled for Tenant Admins on paid plans. Use Regenerate 2FA Secret to rotate your authenticator device.',
            ], Response::HTTP_FORBIDDEN);
        }

        $user->is_mfa_enabled = false;
        $user->mfa_secret = null;
        $user->mfa_recovery_codes = null;
        $user->save();

        $request->session()->forget('profile_mfa_setup');

        $this->auditLogger->logTenantEvent(
            tenantId: $user->tenant_id,
            branchId: $user->branch_id,
            actorId: $user->id,
            eventType: 'MFA_RESET',
            targetType: 'user',
            targetId: $user->id,
            auditMetadata: ['step_up_method' => $stepUp['method']],
            ipAddress: $request->ip(),
        );

        return response()->json([
            'status' => 'mfa_reset',
            'is_mfa_enabled' => false,
        ]);
    }

    /**
     * Enforces step-up credential re-authentication (current password or Tenant Admin Online PIN)
     * prior to modifying or resetting an active 2FA configuration (L2-AUTH-04).
     *
     * @return array{ok: true, method: 'password'|'online_pin'}|array{ok: false, response: JsonResponse}
     */
    private function verifyMfaStepUp(
        Request $request,
        User $user,
        ?string $currentPassword,
        ?string $onlinePin,
        string $action,
    ): array {
        $password = trim((string) ($currentPassword ?? ''));
        $pin = trim((string) ($onlinePin ?? ''));

        if ($password !== '') {
            if (! Hash::check($password, (string) $user->password_hash)) {
                $this->auditLogger->logTenantEvent(
                    tenantId: $user->tenant_id,
                    branchId: $user->branch_id,
                    actorId: $user->id,
                    eventType: 'MFA_STEP_UP_FAILED',
                    targetType: 'user',
                    targetId: $user->id,
                    auditMetadata: ['action' => $action, 'method' => 'password'],
                    ipAddress: $request->ip(),
                );

                return [
                    'ok' => false,
                    'response' => response()->json([
                        'status' => 'error',
                        'code' => 'INVALID_CURRENT_PASSWORD',
                        'message' => 'Current password is incorrect.',
                    ], Response::HTTP_UNPROCESSABLE_ENTITY),
                ];
            }

            return ['ok' => true, 'method' => 'password'];
        }

        if ($pin !== '') {
            if (! $user->isTenantAdmin()) {
                return [
                    'ok' => false,
                    'response' => response()->json([
                        'status' => 'error',
                        'code' => 'TENANT_ADMIN_REQUIRED',
                        'message' => 'Online PIN verification is only available for Tenant Admin and Co-Admin accounts.',
                    ], Response::HTTP_FORBIDDEN),
                ];
            }

            $check = $this->pinSecurity->verifyOnlinePin($user, $pin);
            if (! $check['ok']) {
                $this->auditLogger->logTenantEvent(
                    tenantId: $user->tenant_id,
                    branchId: $user->branch_id,
                    actorId: $user->id,
                    eventType: 'MFA_STEP_UP_FAILED',
                    targetType: 'user',
                    targetId: $user->id,
                    auditMetadata: ['action' => $action, 'method' => 'online_pin', 'reason' => $check['code'] ?? 'invalid_pin'],
                    ipAddress: $request->ip(),
                );

                return [
                    'ok' => false,
                    'response' => response()->json([
                        'status' => 'error',
                        'code' => $check['code'],
                        'message' => $check['message'],
                        'remaining_attempts' => $check['remaining_attempts'] ?? null,
                    ], Response::HTTP_FORBIDDEN),
                ];
            }

            return ['ok' => true, 'method' => 'online_pin'];
        }

        return [
            'ok' => false,
            'response' => response()->json([
                'status' => 'error',
                'code' => 'STEP_UP_REAUTH_REQUIRED',
                'error' => 'STEP_UP_REAUTH_REQUIRED',
                'message' => 'Please verify your current password or Online PIN before modifying or resetting 2FA.',
            ], Response::HTTP_UNPROCESSABLE_ENTITY),
        ];
    }

    public function updateSignature(UpdateSignatureRequest $request): JsonResponse
    {
        $user = $this->actor($request);
        $hasActiveDeputy = DeputyAssignment::where('tenant_id', $user->tenant_id)
            ->where('deputy_user_id', $user->id)
            ->currentlyActive()
            ->exists();

        if (! $this->signaturePolicy->userRequiresSignature($user, $hasActiveDeputy)) {
            return response()->json([
                'status' => 'error',
                'code' => 'SIGNATURE_NOT_REQUIRED_FOR_ROLE',
                'message' => 'Your current role does not require a digital signature.',
            ], Response::HTTP_FORBIDDEN);
        }

        $normalized = $this->signaturePolicy->normalizeSignatureDataUrl(
            (string) $request->validated('signature_data_url'),
        );

        if ($normalized === null) {
            return response()->json([
                'status' => 'error',
                'code' => 'INVALID_SIGNATURE_IMAGE',
                'message' => 'Signature must be a valid PNG, JPEG, or WEBP image (max 1 MB).',
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $now = now();
        $user->signature_data_url = $normalized;
        $user->signature_updated_at = $now;
        $user->save();

        $this->auditLogger->logTenantEvent(
            tenantId: $user->tenant_id,
            branchId: $user->branch_id,
            actorId: $user->id,
            eventType: 'SIGNATURE_UPDATED',
            targetType: 'user',
            targetId: $user->id,
            auditMetadata: ['updated_at' => $now->toIso8601String()],
            ipAddress: $request->ip(),
        );

        return response()->json([
            'status' => 'signature_updated',
            'has_signature' => true,
            'signature_data_url' => $normalized,
            'signature_updated_at' => $now->toIso8601String(),
        ]);
    }

    public function deleteSignature(Request $request): JsonResponse
    {
        $user = $this->actor($request);
        $user->signature_data_url = null;
        $user->signature_updated_at = null;
        $user->save();

        $this->auditLogger->logTenantEvent(
            tenantId: $user->tenant_id,
            branchId: $user->branch_id,
            actorId: $user->id,
            eventType: 'SIGNATURE_REMOVED',
            targetType: 'user',
            targetId: $user->id,
            ipAddress: $request->ip(),
        );

        return response()->json([
            'status' => 'signature_removed',
            'has_signature' => false,
            'signature_data_url' => null,
            'signature_updated_at' => null,
        ]);
    }

    public function updateQuickNav(UpdateQuickNavRequest $request): JsonResponse
    {
        $user = $this->actor($request);

        /** @var list<array{key: string, icon: string}> $slots */
        $slots = array_values(array_map(
            static fn (array $slot): array => [
                'key' => (string) $slot['key'],
                'icon' => (string) $slot['icon'],
            ],
            $request->validated('slots'),
        ));

        $user->quick_nav_slots = $slots;
        $user->save();

        $this->auditLogger->logTenantEvent(
            tenantId: $user->tenant_id,
            branchId: $user->branch_id,
            actorId: $user->id,
            eventType: 'PROFILE_QUICK_NAV_UPDATED',
            targetType: 'user',
            targetId: $user->id,
            auditMetadata: ['slots' => $slots],
            ipAddress: $request->ip(),
        );

        return response()->json([
            'status' => 'quick_nav_updated',
            'quick_nav_slots' => $slots,
        ]);
    }

    public function resetQuickNav(Request $request): JsonResponse
    {
        $user = $this->actor($request);
        $user->quick_nav_slots = null;
        $user->save();

        $this->auditLogger->logTenantEvent(
            tenantId: $user->tenant_id,
            branchId: $user->branch_id,
            actorId: $user->id,
            eventType: 'PROFILE_QUICK_NAV_RESET',
            targetType: 'user',
            targetId: $user->id,
            ipAddress: $request->ip(),
        );

        return response()->json([
            'status' => 'quick_nav_reset',
            'quick_nav_slots' => null,
        ]);
    }
}
