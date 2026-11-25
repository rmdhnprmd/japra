<?php

declare(strict_types=1);

namespace App\Http\Controllers\Auth;

use App\Actions\Auth\AuthenticateStaffIdAction;
use App\Actions\Auth\AuthenticateWorkEmailAction;
use App\Actions\Auth\SignupTrialTenantAction;
use App\Attributes\RequiresPrimaryRead;
use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\Auth\HandoffTicketService;
use App\Services\Auth\PostLoginRouter;
use App\Services\Auth\TotpService;
use App\Services\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Response;

class TenantAuthController extends Controller
{
    public function __construct(
        private readonly SignupTrialTenantAction $signupAction,
        private readonly AuthenticateWorkEmailAction $emailAuthAction,
        private readonly AuthenticateStaffIdAction $staffAuthAction,
        private readonly HandoffTicketService $handoffTickets,
        private readonly PostLoginRouter $router,
        private readonly TotpService $totp,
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

        [$user, $tenant] = $this->emailAuthAction->loadTenantUser(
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

        $this->emailAuthAction->establishSession($request, $user, $tenant);

        return response()->json([
            'status' => 'authenticated',
            'routing' => $this->router->resolve($user, $tenant),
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

        [$user, $tenant] = $this->emailAuthAction->loadTenantUser(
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
            return response()->json([
                'status' => 'error',
                'code' => 'INVALID_MFA_CODE',
                'message' => 'Invalid 6-digit TOTP or recovery code.',
            ], Response::HTTP_UNAUTHORIZED);
        }

        if ($remainingCodes !== null) {
            $conn = DB::connection('pgsql_write');
            $conn->transaction(static function () use ($conn, $tenant, $user, $remainingCodes): void {
                $conn->statement("SELECT set_config('app.current_tenant_id', ?, true)", [$tenant->id]);
                $conn->table('users')
                    ->where('id', $user->id)
                    ->update(['mfa_recovery_codes' => json_encode($remainingCodes, JSON_THROW_ON_ERROR)]);
            });
        }

        $this->emailAuthAction->establishSession(
            $request,
            $user,
            $tenant,
            (bool) ($validated['trust_browser_30d'] ?? ($pending['remember'] ?? false)),
        );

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
            return response()->json([
                'status' => 'error',
                'code' => 'INVALID_MFA_CODE',
                'message' => 'Verification code does not match your authenticator secret.',
            ], Response::HTTP_UNAUTHORIZED);
        }

        $hashedCodes = $this->totp->hashRecoveryCodes($pending['recovery_codes']);
        $conn = DB::connection('pgsql_write');
        $conn->transaction(static function () use ($conn, $pending, $hashedCodes): void {
            $conn->statement("SELECT set_config('app.current_tenant_id', ?, true)", [(string) $pending['tenant_id']]);
            $conn->table('users')
                ->where('id', (string) $pending['user_id'])
                ->update([
                    'is_mfa_enabled' => true,
                    'mfa_secret' => (string) $pending['secret'],
                    'mfa_recovery_codes' => json_encode($hashedCodes, JSON_THROW_ON_ERROR),
                    'updated_at' => now(),
                ]);
        });

        [$user, $tenant] = $this->emailAuthAction->loadTenantUser(
            (string) $pending['tenant_id'],
            (string) $pending['user_id'],
        );

        if ($user === null || $tenant === null) {
            return response()->json(['status' => 'error', 'code' => 'ACCOUNT_NOT_FOUND'], Response::HTTP_NOT_FOUND);
        }

        $this->emailAuthAction->establishSession($request, $user, $tenant, (bool) ($pending['remember'] ?? false));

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

        [$user, $tenant] = $this->emailAuthAction->loadTenantUser(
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

        $this->emailAuthAction->establishSession($request, $user, $tenant, (bool) ($pending['remember'] ?? false));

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
        $exists = DB::connection('pgsql_auth_lookup')
            ->table('users')
            ->select(['id'])
            ->whereRaw('LOWER(email) = ?', [$normalized])
            ->first() !== null;

        if ($exists) {
            DB::connection('pgsql_write')->table('password_reset_tokens')->updateOrInsert(
                ['email' => $normalized],
                [
                    'token' => hash('sha256', Str::random(64)),
                    'created_at' => now(),
                ],
            );
        }

        // Always return neutral 200 response to avoid account enumeration (PRD 12 §2.4)
        return response()->json([
            'status' => 'reset_link_dispatched',
            'sent_to' => $normalized,
            'expires_in_minutes' => 30,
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
        $user->loadMissing(['roles', 'tenant', 'branch']);

        return response()->json([
            'user' => [
                'id' => $user->id,
                'tenant_id' => $user->tenant_id,
                'branch_id' => $user->branch_id,
                'full_name' => $user->full_name,
                'email' => $user->email,
                'staff_id' => $user->staff_id,
                'username' => $user->username,
                'is_mfa_enabled' => $user->is_mfa_enabled,
                'context_version' => $user->context_version,
                'roles' => $user->roleCodes(),
            ],
            'tenant' => $user->tenant ? [
                'id' => $user->tenant->id,
                'legal_name' => $user->tenant->legal_name,
                'display_name' => $user->tenant->display_name,
                'slug' => $user->tenant->slug,
                'entity_type' => $user->tenant->entity_type,
                'sod_profile' => $user->tenant->sod_profile,
                'status' => $user->tenant->status,
                'subscription_tier' => $user->tenant->subscription_tier,
                'onboarding_step' => $user->tenant->onboarding_step,
                'total_onboarding_steps' => $user->tenant->totalOnboardingSteps(),
                'onboarding_completed_at' => $user->tenant->onboarding_completed_at?->toIso8601String(),
                'has_sample_data' => $user->tenant->has_sample_data,
            ] : null,
            'connection' => $context->connectionName(),
            'is_support_session' => $context->isSupportSession(),
        ]);
    }

    public function logout(Request $request): JsonResponse
    {
        Auth::guard('web')->logout();
        if ($request->hasSession()) {
            $request->session()->invalidate();
            $request->session()->regenerateToken();
        }

        return response()->json(['status' => 'logged_out']);
    }
}
