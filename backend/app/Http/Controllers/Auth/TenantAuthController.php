<?php

declare(strict_types=1);

namespace App\Http\Controllers\Auth;

use App\Actions\Auth\AuthenticateStaffIdAction;
use App\Actions\Auth\AuthenticateWorkEmailAction;
use App\Actions\Auth\BuildAuthMePayloadAction;
use App\Actions\Auth\SignupTrialTenantAction;
use App\Attributes\RequiresPrimaryRead;
use App\Http\Controllers\Controller;
use App\Mail\PasswordResetMail;
use App\Models\User;
use App\Services\Auth\HandoffTicketService;
use App\Services\Auth\PostLoginRouter;
use App\Services\Auth\TenantSessionService;
use App\Services\Auth\TotpService;
use App\Services\Security\PasswordPolicy;
use App\Services\SecurityAuditLogger;
use App\Services\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Response;

class TenantAuthController extends Controller
{
    public function __construct(
        private readonly SignupTrialTenantAction $signupAction,
        private readonly AuthenticateWorkEmailAction $emailAuthAction,
        private readonly AuthenticateStaffIdAction $staffAuthAction,
        private readonly BuildAuthMePayloadAction $buildMePayload,
        private readonly HandoffTicketService $handoffTickets,
        private readonly PostLoginRouter $router,
        private readonly TotpService $totp,
        private readonly TenantSessionService $tenantSession,
        private readonly PasswordPolicy $passwordPolicy,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    public function signup(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'full_name' => ['required', 'string', 'min:2', 'max:150'],
            'email' => ['required', 'email', 'max:255'],
            'phone_number' => ['nullable', 'string', 'max:40'],
            'password' => ['required', 'string', 'min:10', 'max:128'],
            'company_name' => ['nullable', 'string', 'max:200'],
            'selected_plan_intent' => ['nullable', 'string', 'in:trial,basic,business,enterprise,custom,TRIAL,BASIC,BUSINESS,ENTERPRISE,CUSTOM'],
        ]);

        $result = $this->signupAction->execute($validated);

        return response()->json($result['body'], $result['http_status']);
    }

    public function exchangeHandoff(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'handoff_code' => ['required', 'string'],
            'purpose' => ['nullable', 'string', 'in:onboarding_handoff,pos_handoff'],
        ]);

        $purpose = $validated['purpose'] ?? 'onboarding_handoff';
        $payload = $this->handoffTickets->consume($validated['handoff_code'], $purpose);

        if ($payload === null || ! isset($payload['tenant_id'], $payload['user_id'])) {
            return response()->json([
                'status' => 'error',
                'code' => 'INVALID_OR_EXPIRED_HANDOFF',
                'message' => 'Handoff ticket is invalid, expired, or has already been consumed.',
            ], Response::HTTP_UNAUTHORIZED);
        }

        [$user, $tenant] = $this->tenantSession->loadTenantUser(
            (string) $payload['tenant_id'],
            (string) $payload['user_id'],
        );

        if ($user === null || $tenant === null) {
            return response()->json([
                'status' => 'error',
                'code' => 'INVALID_OR_EXPIRED_HANDOFF',
                'message' => 'Handoff account could not be resolved.',
            ], Response::HTTP_UNAUTHORIZED);
        }

        $this->tenantSession->establishSession($request, $user, $tenant);

        return response()->json([
            'status' => 'authenticated',
            'routing' => $this->router->resolve($user, $tenant),
        ]);
    }

    public function exchangeSupportHandoff(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'ticket' => ['required', 'string', 'min:20', 'max:128'],
        ]);

        $tokenHash = hash('sha256', (string) $validated['ticket']);
        $resolved = DB::connection('pgsql_write')->selectOne(
            'SELECT * FROM resolve_support_handoff_session(?)',
            [$tokenHash],
        );

        if (
            $resolved === null
            || (string) $resolved->status !== 'ACTIVE'
            || $resolved->handoff_consumed_at !== null
            || $resolved->handoff_expires_at === null
            || $resolved->session_expires_at === null
            || Carbon::parse((string) $resolved->handoff_expires_at)->isPast()
            || Carbon::parse((string) $resolved->session_expires_at)->isPast()
            || Cache::get("support_session:revoked:{$resolved->session_id}")
        ) {
            Log::warning('auth.support_handoff_rejected', [
                'reason' => 'invalid_expired_or_revoked',
            ]);

            return response()->json([
                'status' => 'error',
                'code' => 'INVALID_OR_EXPIRED_SUPPORT_HANDOFF',
                'error' => 'INVALID_OR_EXPIRED_SUPPORT_HANDOFF',
                'message' => 'Support handoff ticket is invalid, expired, revoked, or has already been used.',
            ], Response::HTTP_UNAUTHORIZED);
        }

        $tenantId = (string) $resolved->tenant_id;
        $sessionId = (string) $resolved->session_id;

        $targetUserId = $this->tenantSession->runAsTenant($tenantId, static function ($conn) use ($sessionId): ?string {
            $updated = $conn->table('platform_support_sessions')
                ->where('id', $sessionId)
                ->where('status', 'ACTIVE')
                ->whereNull('handoff_consumed_at')
                ->update([
                    'handoff_consumed_at' => now(),
                    'handoff_token_hash' => null,
                    'updated_at' => now(),
                ]);

            if ($updated === 0) {
                return null;
            }

            $sessionRow = $conn->table('platform_support_sessions')
                ->where('id', $sessionId)
                ->first(['approved_by_user_id']);

            if ($sessionRow !== null && $sessionRow->approved_by_user_id !== null) {
                $approver = $conn->table('users')
                    ->where('id', $sessionRow->approved_by_user_id)
                    ->where('status', 'ACTIVE')
                    ->first(['id']);
                if ($approver !== null) {
                    return (string) $approver->id;
                }
            }

            $adminId = $conn->table('users as u')
                ->join('role_user as ru', 'ru.user_id', '=', 'u.id')
                ->join('roles as r', 'r.id', '=', 'ru.role_id')
                ->where('u.tenant_id', $conn->selectOne("SELECT current_setting('app.current_tenant_id', true) AS tid")->tid)
                ->where('u.status', 'ACTIVE')
                ->whereIn('r.code', ['TENANT_ADMIN', 'CO_ADMIN'])
                ->value('u.id');

            if ($adminId !== null) {
                return (string) $adminId;
            }

            $fallbackId = $conn->table('users')
                ->where('status', 'ACTIVE')
                ->value('id');

            return $fallbackId !== null ? (string) $fallbackId : null;
        });

        if ($targetUserId === null) {
            return response()->json([
                'status' => 'error',
                'code' => 'INVALID_OR_EXPIRED_SUPPORT_HANDOFF',
                'error' => 'INVALID_OR_EXPIRED_SUPPORT_HANDOFF',
                'message' => 'Support session could not be activated for this workspace.',
            ], Response::HTTP_UNAUTHORIZED);
        }

        [$user, $tenant] = $this->tenantSession->loadTenantUser($tenantId, $targetUserId);
        if ($user === null || $tenant === null) {
            return response()->json([
                'status' => 'error',
                'code' => 'INVALID_OR_EXPIRED_SUPPORT_HANDOFF',
                'error' => 'INVALID_OR_EXPIRED_SUPPORT_HANDOFF',
                'message' => 'Support target workspace account could not be resolved.',
            ], Response::HTTP_UNAUTHORIZED);
        }

        $expiresAtIso = Carbon::parse((string) $resolved->session_expires_at)->toIso8601String();
        $staffName = trim((string) ($resolved->operator_name ?? '')) !== ''
            ? (string) $resolved->operator_name
            : 'Japra Support';
        $staffEmail = (string) ($resolved->operator_email ?? '');

        $this->tenantSession->establishSession($request, $user, $tenant, false);
        $request->session()->put('support_session', [
            'session_id' => $sessionId,
            'platform_user_id' => (string) $resolved->platform_user_id,
            'staff_name' => $staffName,
            'staff_email' => $staffEmail,
            'started_at' => now()->toIso8601String(),
            'expires_at' => $expiresAtIso,
        ]);

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: $user->branch_id,
            actorId: $user->id,
            eventType: 'SUPPORT_SESSION_STARTED',
            targetType: 'platform_support_session',
            targetId: $sessionId,
            auditMetadata: [
                'platform_user_id' => (string) $resolved->platform_user_id,
                'staff_name' => $staffName,
                'staff_email' => $staffEmail,
                'expires_at' => $expiresAtIso,
                'read_only_mode' => 'SET LOCAL TRANSACTION READ ONLY',
            ],
            ipAddress: $request->ip(),
        );

        $this->auditLogger->logPlatformEvent(
            platformUserId: (string) $resolved->platform_user_id,
            action: 'PLATFORM_SUPPORT_HANDOFF_CONSUMED',
            targetTenantId: $tenant->id,
            targetType: 'platform_support_session',
            targetId: $sessionId,
            auditMetadata: ['expires_at' => $expiresAtIso],
            ipAddress: $request->ip(),
        );

        return response()->json([
            'status' => 'authenticated',
            'is_support_session' => true,
            'support_session' => [
                'session_id' => $sessionId,
                'staff_name' => $staffName,
                'expires_at' => $expiresAtIso,
            ],
            'routing' => [
                'redirect_path' => '/dashboard',
            ],
        ]);
    }

    public function loginEmail(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'email' => ['required', 'email', 'max:255'],
            'password' => ['required', 'string', 'min:8', 'max:128'],
            'remember_device' => ['sometimes', 'boolean'],
        ]);

        $result = $this->emailAuthAction->execute(
            request: $request,
            email: $validated['email'],
            password: $validated['password'],
            rememberDevice: (bool) ($validated['remember_device'] ?? false),
        );

        $status = (string) ($result['body']['status'] ?? 'unknown');
        if ($result['http_status'] >= 400) {
            Log::warning('auth.login_email_failed', [
                'http_status' => $result['http_status'],
                'code' => $result['body']['code'] ?? null,
            ]);
        } else {
            Log::info('auth.login_email_succeeded', [
                'http_status' => $result['http_status'],
                'auth_status' => $status,
            ]);
        }

        return response()->json($result['body'], $result['http_status']);
    }

    public function loginStaff(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'tenant_slug' => ['required', 'string', 'max:80'],
            'staff_id' => ['required', 'string', 'max:80'],
            'credential_mode' => ['required', 'string', 'in:password,pos_pin'],
            'credential' => ['required', 'string', 'min:6', 'max:128'],
        ]);

        $result = $this->staffAuthAction->execute(
            request: $request,
            tenantSlug: $validated['tenant_slug'],
            identifier: $validated['staff_id'],
            credentialMode: $validated['credential_mode'],
            credential: $validated['credential'],
        );

        if ($result['http_status'] >= 400) {
            Log::warning('auth.login_staff_failed', [
                'tenant_slug' => $validated['tenant_slug'],
                'credential_mode' => $validated['credential_mode'],
                'http_status' => $result['http_status'],
                'code' => $result['body']['code'] ?? null,
            ]);
        } else {
            Log::info('auth.login_staff_succeeded', [
                'tenant_slug' => $validated['tenant_slug'],
                'credential_mode' => $validated['credential_mode'],
                'auth_status' => $result['body']['status'] ?? 'unknown',
            ]);
        }

        return response()->json($result['body'], $result['http_status']);
    }

    public function verifyMfa(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'code' => ['required', 'string', 'min:6', 'max:32'],
            'is_backup_code' => ['sometimes', 'boolean'],
            'trust_browser_30d' => ['sometimes', 'boolean'],
        ]);

        $pending = $request->session()->get('mfa_pending');
        if (! is_array($pending) || ! isset($pending['tenant_id'], $pending['user_id'])) {
            return response()->json([
                'status' => 'error',
                'code' => 'MFA_SESSION_EXPIRED',
                'message' => 'No pending 2FA challenge found. Please sign in again.',
            ], Response::HTTP_UNAUTHORIZED);
        }

        [$user, $tenant] = $this->tenantSession->loadTenantUser(
            (string) $pending['tenant_id'],
            (string) $pending['user_id'],
        );

        if ($user === null || $tenant === null) {
            return response()->json([
                'status' => 'error',
                'code' => 'MFA_SESSION_EXPIRED',
                'message' => 'Account could not be resolved.',
            ], Response::HTTP_UNAUTHORIZED);
        }

        $isBackup = (bool) ($validated['is_backup_code'] ?? false);
        $verified = false;
        $remainingCodes = null;

        if ($isBackup && is_array($user->mfa_recovery_codes)) {
            $remainingCodes = $this->totp->consumeRecoveryCode($user->mfa_recovery_codes, $validated['code']);
            $verified = $remainingCodes !== null;
        } elseif (is_string($user->mfa_secret) && $user->mfa_secret !== '') {
            $verified = $this->totp->verifyCode($user->mfa_secret, $validated['code']);
        }

        if (! $verified) {
            Log::warning('auth.mfa_verify_failed', [
                'tenant_id' => $tenant->id,
                'user_id' => $user->id,
                'is_backup_code' => $isBackup,
            ]);

            return response()->json([
                'status' => 'error',
                'code' => 'INVALID_MFA_CODE',
                'message' => 'Invalid 6-digit TOTP or recovery code.',
            ], Response::HTTP_UNAUTHORIZED);
        }

        if ($remainingCodes !== null) {
            $this->tenantSession->runAsTenant($tenant->id, static function ($conn) use ($user, $remainingCodes): void {
                $conn->table('users')
                    ->where('id', $user->id)
                    ->update(['mfa_recovery_codes' => json_encode($remainingCodes, JSON_THROW_ON_ERROR)]);
            });
        }

        $this->tenantSession->establishSession(
            $request,
            $user,
            $tenant,
            (bool) ($validated['trust_browser_30d'] ?? ($pending['remember'] ?? false)),
        );

        Log::info('auth.mfa_verified', [
            'tenant_id' => $tenant->id,
            'user_id' => $user->id,
            'used_backup_code' => $isBackup,
        ]);

        return response()->json([
            'status' => 'authenticated',
            'routing' => $this->router->resolve($user, $tenant),
        ]);
    }

    public function activateMfa(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'code' => ['required', 'string', 'size:6'],
        ]);

        $pending = $request->session()->get('mfa_setup_pending');
        if (! is_array($pending) || ! isset($pending['tenant_id'], $pending['user_id'], $pending['secret'], $pending['recovery_codes'])) {
            return response()->json([
                'status' => 'error',
                'code' => 'MFA_SETUP_SESSION_EXPIRED',
                'message' => '2FA setup session has expired. Please sign in again.',
            ], Response::HTTP_UNAUTHORIZED);
        }

        if (! $this->totp->verifyCode((string) $pending['secret'], $validated['code'])) {
            Log::warning('auth.mfa_activate_failed', [
                'tenant_id' => (string) $pending['tenant_id'],
                'user_id' => (string) $pending['user_id'],
            ]);

            return response()->json([
                'status' => 'error',
                'code' => 'INVALID_MFA_CODE',
                'message' => 'Verification code does not match your authenticator secret.',
            ], Response::HTTP_UNAUTHORIZED);
        }

        $hashedCodes = $this->totp->hashRecoveryCodes($pending['recovery_codes']);
        $this->tenantSession->runAsTenant((string) $pending['tenant_id'], static function ($conn) use ($pending, $hashedCodes): void {
            $conn->table('users')
                ->where('id', (string) $pending['user_id'])
                ->update([
                    'is_mfa_enabled' => true,
                    'mfa_secret' => (string) $pending['secret'],
                    'mfa_recovery_codes' => json_encode($hashedCodes, JSON_THROW_ON_ERROR),
                    'updated_at' => now(),
                ]);
        });

        [$user, $tenant] = $this->tenantSession->loadTenantUser(
            (string) $pending['tenant_id'],
            (string) $pending['user_id'],
        );

        if ($user === null || $tenant === null) {
            return response()->json(['status' => 'error', 'code' => 'ACCOUNT_NOT_FOUND'], Response::HTTP_NOT_FOUND);
        }

        $this->tenantSession->establishSession($request, $user, $tenant, (bool) ($pending['remember'] ?? false));

        return response()->json([
            'status' => 'authenticated',
            'routing' => $this->router->resolve($user, $tenant),
        ]);
    }

    public function skipTrialMfa(Request $request): JsonResponse
    {
        $pending = $request->session()->get('mfa_setup_pending');
        if (! is_array($pending) || ($pending['mode'] ?? null) !== 'trial_soft_nudge') {
            return response()->json([
                'status' => 'error',
                'code' => 'MFA_SKIP_NOT_ALLOWED',
                'message' => 'Skipping 2FA is only allowed during the 14-day Trial Soft-Nudge.',
            ], Response::HTTP_FORBIDDEN);
        }

        [$user, $tenant] = $this->tenantSession->loadTenantUser(
            (string) $pending['tenant_id'],
            (string) $pending['user_id'],
        );

        if ($user === null || $tenant === null || $tenant->status !== 'TRIAL') {
            return response()->json([
                'status' => 'error',
                'code' => 'MFA_SKIP_NOT_ALLOWED',
                'message' => 'Skipping 2FA is only permitted in active Trial mode.',
            ], Response::HTTP_FORBIDDEN);
        }

        $this->tenantSession->establishSession($request, $user, $tenant, (bool) ($pending['remember'] ?? false));

        return response()->json([
            'status' => 'authenticated',
            'routing' => $this->router->resolve($user, $tenant),
        ]);
    }

    public function forgotPassword(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'email' => ['required', 'email', 'max:255'],
        ]);

        $normalized = strtolower(trim($validated['email']));
        $ttlMinutes = max(1, (int) config('japra.password_reset_ttl_minutes', 30));

        $lookup = DB::connection('pgsql_auth_lookup')
            ->table('users')
            ->select(['id', 'tenant_id', 'email', 'status'])
            ->whereRaw('LOWER(email) = ?', [$normalized])
            ->first();

        if ($lookup !== null && $lookup->status === 'ACTIVE') {
            [$user, $tenant] = $this->tenantSession->loadTenantUser(
                (string) $lookup->tenant_id,
                (string) $lookup->id,
            );

            if ($user !== null && $tenant !== null) {
                $rawToken = bin2hex(random_bytes(32));
                $hashedToken = hash('sha256', $rawToken);

                DB::connection('pgsql_write')->table('password_reset_tokens')->updateOrInsert(
                    ['email' => $normalized],
                    [
                        'token' => $hashedToken,
                        'created_at' => now(),
                    ],
                );

                $resetUrl = rtrim((string) config('japra.erp_app_url', 'https://app.japra.com'), '/')
                    .'/reset-password?token='.urlencode($rawToken)
                    .'&email='.urlencode($normalized);

                Mail::to($normalized)->send(new PasswordResetMail(
                    recipientName: (string) $user->full_name,
                    email: $normalized,
                    resetUrl: $resetUrl,
                    expiresInMinutes: $ttlMinutes,
                    tenantDisplayName: (string) ($tenant->display_name ?: $tenant->legal_name ?: 'JapraERP'),
                ));

                $this->auditLogger->logTenantEvent(
                    tenantId: $tenant->id,
                    branchId: $user->branch_id,
                    actorId: $user->id,
                    eventType: 'PASSWORD_RESET_REQUESTED',
                    targetType: 'user',
                    targetId: $user->id,
                    auditMetadata: ['expires_in_minutes' => $ttlMinutes],
                    ipAddress: $request->ip(),
                );
            }
        }

        // Always return neutral 200 response to avoid account enumeration (PRD 12 §2.4)
        return response()->json([
            'status' => 'reset_link_dispatched',
            'sent_to' => $normalized,
            'expires_in_minutes' => $ttlMinutes,
        ]);
    }

    public function resetPassword(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'email' => ['required', 'email', 'max:255'],
            'token' => ['required', 'string', 'min:32', 'max:256'],
            'password' => ['required', 'string', 'min:8', 'max:128', 'confirmed'],
        ]);

        $normalized = strtolower(trim($validated['email']));
        $ttlMinutes = max(1, (int) config('japra.password_reset_ttl_minutes', 30));
        $writeConn = DB::connection('pgsql_write');

        $record = $writeConn->table('password_reset_tokens')
            ->where('email', $normalized)
            ->first();

        $tokenHash = hash('sha256', $validated['token']);
        $isExpired = $record !== null
            && $record->created_at !== null
            && Carbon::parse((string) $record->created_at)->addMinutes($ttlMinutes)->isPast();

        if ($isExpired) {
            $writeConn->table('password_reset_tokens')->where('email', $normalized)->delete();
        }

        if (
            $record === null
            || $isExpired
            || ! hash_equals((string) $record->token, $tokenHash)
        ) {
            Log::warning('auth.password_reset_invalid_token', [
                'expired' => $isExpired,
            ]);

            return response()->json([
                'status' => 'error',
                'code' => 'INVALID_OR_EXPIRED_RESET_TOKEN',
                'error' => 'INVALID_OR_EXPIRED_RESET_TOKEN',
                'message' => 'This password reset link is invalid or has expired. Please request a new reset link.',
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $lookup = DB::connection('pgsql_auth_lookup')
            ->table('users')
            ->select(['id', 'tenant_id', 'status'])
            ->whereRaw('LOWER(email) = ?', [$normalized])
            ->first();

        if ($lookup === null || $lookup->status !== 'ACTIVE') {
            return response()->json([
                'status' => 'error',
                'code' => 'INVALID_OR_EXPIRED_RESET_TOKEN',
                'error' => 'INVALID_OR_EXPIRED_RESET_TOKEN',
                'message' => 'This password reset link is invalid or has expired. Please request a new reset link.',
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        [$user, $tenant] = $this->tenantSession->loadTenantUser(
            (string) $lookup->tenant_id,
            (string) $lookup->id,
        );

        if ($user === null || $tenant === null) {
            return response()->json([
                'status' => 'error',
                'code' => 'INVALID_OR_EXPIRED_RESET_TOKEN',
                'error' => 'INVALID_OR_EXPIRED_RESET_TOKEN',
                'message' => 'This password reset link is invalid or has expired. Please request a new reset link.',
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        // Validate PasswordPolicy BEFORE consuming token so the user can retry with a compliant password
        if ($passwordError = $this->passwordPolicy->validate($validated['password'], $user->isTenantAdmin())) {
            return response()->json([
                'status' => 'error',
                'code' => $passwordError['code'],
                'error' => $passwordError['code'],
                'message' => $passwordError['message'],
                'errors' => [
                    'password' => [$passwordError['message']],
                ],
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $consumed = $this->tenantSession->runAsTenant($tenant->id, function ($conn) use ($user, $normalized, $tokenHash, $validated): bool {
            $deleted = $conn->table('password_reset_tokens')
                ->where('email', $normalized)
                ->where('token', $tokenHash)
                ->delete();

            if ($deleted === 0) {
                return false;
            }

            $conn->table('users')
                ->where('id', $user->id)
                ->update([
                    'password_hash' => Hash::make($validated['password']),
                    'remember_token' => Str::random(60),
                    'context_version' => (int) $user->context_version + 1,
                    'force_change_credentials' => false,
                    'updated_at' => now(),
                ]);

            $this->tenantSession->revokeAllUserSessions($user->id);

            return true;
        });

        if (! $consumed) {
            return response()->json([
                'status' => 'error',
                'code' => 'INVALID_OR_EXPIRED_RESET_TOKEN',
                'error' => 'INVALID_OR_EXPIRED_RESET_TOKEN',
                'message' => 'This password reset link is invalid or has expired. Please request a new reset link.',
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        RateLimiter::clear('auth:email:'.sha1("{$normalized}|{$request->ip()}"));

        if ($request->hasSession() && Auth::guard('web')->check()) {
            Auth::guard('web')->logout();
            $request->session()->invalidate();
            $request->session()->regenerateToken();
        }

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: $user->branch_id,
            actorId: $user->id,
            eventType: 'PASSWORD_RESET_COMPLETED',
            targetType: 'user',
            targetId: $user->id,
            auditMetadata: ['sessions_revoked' => true],
            ipAddress: $request->ip(),
        );

        Log::info('auth.password_reset_completed', [
            'tenant_id' => $tenant->id,
            'user_id' => $user->id,
        ]);

        return response()->json([
            'status' => 'password_reset_completed',
            'message' => 'Your password has been reset. All previous sessions have been signed out.',
        ]);
    }

    public function issuePosHandoff(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        $code = $this->handoffTickets->issue('pos_handoff', [
            'user_id' => $user->id,
            'tenant_id' => $user->tenant_id,
            'branch_id' => $user->branch_id,
        ]);

        return response()->json([
            'handoff_code' => $code,
            'expires_in_seconds' => (int) config('japra.handoff_ttl_seconds', 60),
            'redirect_url' => rtrim((string) config('japra.pos_app_url'), '/')."/pos/register?handoff_code={$code}",
        ]);
    }

    #[RequiresPrimaryRead]
    public function me(Request $request, TenantContext $context): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        return response()->json($this->buildMePayload->execute($user, $context));
    }

    public function logout(Request $request): JsonResponse
    {
        if ($request->hasSession()) {
            $supportSession = $request->session()->get('support_session');
            $user = $request->user();
            if (is_array($supportSession) && isset($supportSession['session_id']) && $user instanceof User) {
                $sessionId = (string) $supportSession['session_id'];
                $this->tenantSession->runAsTenant($user->tenant_id, static function ($conn) use ($sessionId): void {
                    $conn->table('platform_support_sessions')
                        ->where('id', $sessionId)
                        ->where('status', 'ACTIVE')
                        ->update([
                            'status' => 'REVOKED',
                            'ended_at' => now(),
                            'updated_at' => now(),
                        ]);
                });

                $this->auditLogger->logTenantEvent(
                    tenantId: $user->tenant_id,
                    branchId: $user->branch_id,
                    actorId: $user->id,
                    eventType: 'SUPPORT_SESSION_ENDED',
                    targetType: 'platform_support_session',
                    targetId: $sessionId,
                    auditMetadata: [
                        'reason' => 'operator_logout',
                        'staff_name' => $supportSession['staff_name'] ?? 'Japra Support',
                    ],
                    ipAddress: $request->ip(),
                );
            }
        }

        Auth::guard('web')->logout();
        if ($request->hasSession()) {
            $request->session()->invalidate();
            $request->session()->regenerateToken();
        }

        return response()->json(['status' => 'logged_out']);
    }
}
