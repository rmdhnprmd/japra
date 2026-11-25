<?php

declare(strict_types=1);

namespace App\Http\Controllers\Profile;

use App\Http\Controllers\Controller;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Auth\TotpService;
use App\Services\Security\PinSecurityService;
use App\Services\SecurityAuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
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
        private readonly TotpService $totp,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    public function updatePassword(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $user->loadMissing('roles');

        $validated = $request->validate([
            'current_password' => ['required', 'string'],
            'new_password' => ['required', 'string', 'min:8', 'max:128', 'different:current_password'],
        ]);

        if (! Hash::check($validated['current_password'], (string) $user->password_hash)) {
            return response()->json([
                'status' => 'error',
                'code' => 'INVALID_CURRENT_PASSWORD',
                'message' => 'Current password is incorrect.',
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $newPassword = (string) $validated['new_password'];
        if ($user->isTenantAdmin()) {
            $strong = strlen($newPassword) >= 10
                && preg_match('/[A-Z]/', $newPassword) === 1
                && preg_match('/[a-z]/', $newPassword) === 1
                && preg_match('/\d/', $newPassword) === 1
                && preg_match('/[^A-Za-z0-9]/', $newPassword) === 1;

            if (! $strong) {
                return response()->json([
                    'status' => 'error',
                    'code' => 'WEAK_ADMIN_PASSWORD',
                    'message' => 'Admin password must be at least 10 characters with uppercase, lowercase, number, and symbol.',
                ], Response::HTTP_UNPROCESSABLE_ENTITY);
            }
        } else {
            $alnum = strlen($newPassword) >= 8
                && preg_match('/[A-Za-z]/', $newPassword) === 1
                && preg_match('/\d/', $newPassword) === 1;

            if (! $alnum) {
                return response()->json([
                    'status' => 'error',
                    'code' => 'WEAK_BRANCH_PASSWORD',
                    'message' => 'Password must be at least 8 alphanumeric characters (letters and numbers).',
                ], Response::HTTP_UNPROCESSABLE_ENTITY);
            }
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

    public function updatePosPin(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $user->loadMissing('roles');

        $validated = $request->validate([
            'current_password' => ['required', 'string'],
            'new_pos_pin' => ['required', 'string', 'regex:/^\d{6}$/'],
        ]);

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

        $user->pos_pin_hash = Hash::make($validated['new_pos_pin']);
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

    public function updateOnlinePin(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $user->loadMissing('roles');

        if (! $user->isTenantAdmin()) {
            return response()->json([
                'status' => 'error',
                'code' => 'TENANT_ADMIN_REQUIRED',
                'message' => 'Online PIN is exclusive to Tenant Admin and Co-Admin accounts.',
            ], Response::HTTP_FORBIDDEN);
        }

        $validated = $request->validate([
            'mode' => ['required', 'string', 'in:change,reset'],
            'current_pin' => ['nullable', 'string', 'regex:/^\d{6,8}$/'],
            'current_password' => ['nullable', 'string'],
            'new_online_pin' => ['required', 'string', 'regex:/^\d{6,8}$/'],
        ]);

        if ($this->pinSecurity->isWeakPin($validated['new_online_pin'])) {
            return response()->json([
                'status' => 'error',
                'code' => 'WEAK_PIN_REJECTED',
                'message' => 'Weak PIN combinations are not permitted.',
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $tenant = Tenant::findOrFail($user->tenant_id);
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

    public function setupMfa(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $secret = $this->totp->generateSecret();
        $recoveryCodes = $this->totp->generateRecoveryCodes();
        $accountLabel = $user->email ?? $user->staff_id ?? $user->id;

        $request->session()->put('profile_mfa_setup', [
            'user_id' => $user->id,
            'secret' => $secret,
            'recovery_codes' => $recoveryCodes,
        ]);

        return response()->json([
            'secret' => $secret,
            'otpauth_uri' => $this->totp->buildOtpAuthUri($secret, $accountLabel),
            'recovery_codes' => $recoveryCodes,
        ]);
    }

    public function enableMfa(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        $validated = $request->validate([
            'code' => ['required', 'string', 'size:6'],
        ]);

        $pending = $request->session()->get('profile_mfa_setup');
        if (! is_array($pending) || ($pending['user_id'] ?? null) !== $user->id || ! isset($pending['secret'], $pending['recovery_codes'])) {
            return response()->json([
                'status' => 'error',
                'code' => 'MFA_SETUP_SESSION_EXPIRED',
                'message' => 'No active 2FA setup found. Start setup again.',
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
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
            ipAddress: $request->ip(),
        );

        return response()->json([
            'status' => 'mfa_enabled',
            'is_mfa_enabled' => true,
        ]);
    }
}

