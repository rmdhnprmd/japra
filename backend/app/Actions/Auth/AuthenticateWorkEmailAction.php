<?php

declare(strict_types=1);

namespace App\Actions\Auth;

use App\Data\StructuredBlockPayload;
use App\Enums\RuleCode;
use App\Enums\SecurityErrorCode;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Auth\PostLoginRouter;
use App\Services\Auth\TotpService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;
use Symfony\Component\HttpFoundation\Response;

/**
 * Path 1 Authentication: Work Email + Password via narrow pre-RLS role app_auth_lookup (PRD 12 §2.1).
 */
final class AuthenticateWorkEmailAction
{
    public function __construct(
        private readonly PostLoginRouter $router,
        private readonly TotpService $totp,
    ) {}

    /**
     * @return array{http_status: int, body: array<string, mixed>}
     */
    public function execute(Request $request, string $email, string $password, bool $rememberDevice = false): array
    {
        $normalizedEmail = strtolower(trim($email));
        $rateKey = 'auth:email:'.sha1("{$normalizedEmail}|{$request->ip()}");

        if (RateLimiter::tooManyAttempts($rateKey, 5)) {
            $seconds = RateLimiter::availableIn($rateKey);

            return [
                'http_status' => Response::HTTP_TOO_MANY_REQUESTS,
                'body' => [
                    'status' => 'error',
                    'code' => 'RATE_LIMIT_EXCEEDED',
                    'message' => 'Too many failed sign-in attempts for this account. Please wait before retrying.',
                    'retry_after_seconds' => $seconds,
                ],
            ];
        }

        // 1. Pre-RLS lookup via app_auth_lookup (NOBYPASSRLS + users_auth_lookup_select)
        $lookupUser = DB::connection('pgsql_auth_lookup')
            ->table('users')
            ->select([
                'id',
                'tenant_id',
                'branch_id',
                'email',
                'password_hash',
                'context_version',
                'status',
                'is_mfa_enabled',
            ])
            ->whereRaw('LOWER(email) = ?', [$normalizedEmail])
            ->first();

        if ($lookupUser === null || ! Hash::check($password, (string) $lookupUser->password_hash)) {
            RateLimiter::hit($rateKey, 900);

            return [
                'http_status' => Response::HTTP_UNAUTHORIZED,
                'body' => [
                    'status' => 'error',
                    'code' => 'INVALID_CREDENTIALS',
                    'message' => 'Invalid email address or password.',
                ],
            ];
        }

        if ($lookupUser->status !== 'ACTIVE') {
            RateLimiter::hit($rateKey, 900);

            return [
                'http_status' => Response::HTTP_FORBIDDEN,
                'body' => [
                    'status' => 'error',
                    'code' => 'ACCOUNT_INACTIVE',
                    'message' => 'Your user account is currently inactive. Please contact your Tenant Admin.',
                ],
            ];
        }

        // 2. Switch to app_runtime under FORCE RLS with SET LOCAL app.current_tenant_id
        [$user, $tenant] = $this->loadTenantUser((string) $lookupUser->tenant_id, (string) $lookupUser->id);

        if ($user === null || $tenant === null) {
            return [
                'http_status' => Response::HTTP_UNAUTHORIZED,
                'body' => [
                    'status' => 'error',
                    'code' => 'INVALID_CREDENTIALS',
                    'message' => 'Invalid email address or password.',
                ],
            ];
        }

        // 3. Enforce Hard Suspended & Archived Branch rules (PRD 12 §2.3)
        if (
            ! $user->isTenantAdmin()
            && ($tenant->status === 'HARD_SUSPENDED' || $user->branch?->status === 'ARCHIVED')
        ) {
            $payload = new StructuredBlockPayload(
                ruleCode: RuleCode::SUBSCRIPTION_HARD_SUSPENDED,
                responseCategory: RuleCode::SUBSCRIPTION_HARD_SUSPENDED->category(),
                i18nKey: 'auth.error.workspace_or_branch_inactive',
                userMessage: "Access temporarily unavailable. Your organization's workspace or assigned branch is currently inactive. Please contact your Tenant Admin.",
                nextStepActor: 'TENANT_ADMIN',
                auditMetadata: [
                    'tenant_status' => $tenant->status,
                    'branch_status' => $user->branch?->status,
                ],
            );

            return [
                'http_status' => Response::HTTP_FORBIDDEN,
                'body' => $payload->toArray(),
            ];
        }

        RateLimiter::clear($rateKey);

        // 4. Evaluate 2FA / MFA Policy (PRD 12 §2.2)
        if ($user->is_mfa_enabled) {
            $request->session()->put('mfa_pending', [
                'user_id' => $user->id,
                'tenant_id' => $tenant->id,
                'remember' => $rememberDevice,
                'issued_at' => now()->toIso8601String(),
            ]);

            return [
                'http_status' => Response::HTTP_OK,
                'body' => [
                    'status' => 'mfa_required',
                    'challenge' => [
                        'identifier' => $user->email,
                        'role_label' => $user->roles->first()?->name ?? 'Tenant Admin',
                        'tenant_slug' => $tenant->slug,
                        'tenant_name' => $tenant->display_name,
                        'passkey_available' => true,
                    ],
                ],
            ];
        }

        if ($user->isTenantAdmin() && ! $user->is_mfa_enabled) {
            $secret = $this->totp->generateSecret();
            $recoveryCodes = $this->totp->generateRecoveryCodes();

            $request->session()->put('mfa_setup_pending', [
                'user_id' => $user->id,
                'tenant_id' => $tenant->id,
                'secret' => $secret,
                'recovery_codes' => $recoveryCodes,
                'remember' => $rememberDevice,
                'mode' => $tenant->status === 'TRIAL' ? 'trial_soft_nudge' : 'mandatory',
            ]);

            if ($tenant->status === 'TRIAL' && $tenant->subscription_tier === 'TRIAL') {
                return [
                    'http_status' => Response::HTTP_OK,
                    'body' => [
                        'status' => 'mfa_setup_required',
                        'setup' => [
                            'identifier' => $user->email,
                            'tenant_slug' => $tenant->slug,
                            'mode' => 'trial_soft_nudge',
                            'totp_secret' => $secret,
                            'issuer_account' => "JapraERP:{$user->email}",
                            'recovery_codes' => $recoveryCodes,
                        ],
                    ],
                ];
            }

            // Paid plan without MFA -> Hard-Enforced 403 MFA_SETUP_REQUIRED (+ 24h PIN cooling metadata if active)
            $auditMeta = ['requires_mfa_activation' => true];
            if ($tenant->isPinCoolingActive()) {
                $remainingSeconds = max(0, (int) now()->diffInSeconds($tenant->pin_cooling_ends_at, false));
                $auditMeta['pin_cooling'] = [
                    'code' => SecurityErrorCode::PIN_RESET_COOLING_PERIOD_ACTIVE->value,
                    'cooling_period_ends_at' => $tenant->pin_cooling_ends_at?->toIso8601String(),
                    'remaining_seconds' => $remainingSeconds,
                ];
            }

            $payload = new StructuredBlockPayload(
                ruleCode: SecurityErrorCode::MFA_SETUP_REQUIRED,
                responseCategory: 'BLOCK',
                i18nKey: 'security.error.mfa_setup_required',
                userMessage: 'Two-factor authentication (TOTP or Passkey) is mandatory for Tenant Admins on paid plans.',
                nextStepActor: 'TENANT_ADMIN',
                auditMetadata: $auditMeta,
            );

            return [
                'http_status' => Response::HTTP_FORBIDDEN,
                'body' => [
                    ...$payload->toArray(),
                    'setup' => [
                        'identifier' => $user->email,
                        'tenant_slug' => $tenant->slug,
                        'mode' => 'mandatory',
                        'totp_secret' => $secret,
                        'issuer_account' => "JapraERP:{$user->email}",
                        'recovery_codes' => $recoveryCodes,
                    ],
                ],
            ];
        }

        // 5. Establish stateful Host-Only session (japra_erp_session)
        $this->establishSession($request, $user, $tenant, $rememberDevice);

        return [
            'http_status' => Response::HTTP_OK,
            'body' => [
                'status' => 'authenticated',
                'routing' => $this->router->resolve($user, $tenant),
            ],
        ];
    }

    public function establishSession(Request $request, User $user, Tenant $tenant, bool $remember = false): void
    {
        Auth::guard('web')->login($user, $remember);
        $request->session()->regenerate();
        $request->session()->put('auth_tenant_id', $tenant->id);
        $request->session()->put('auth_context_version', (int) $user->context_version);
        $request->session()->forget(['mfa_pending', 'mfa_setup_pending']);
    }

    /**
     * @return array{0: ?User, 1: ?Tenant}
     */
    public function loadTenantUser(string $tenantId, string $userId): array
    {
        $conn = DB::connection('pgsql_write');

        return $conn->transaction(static function () use ($conn, $tenantId, $userId): array {
            $conn->statement("SELECT set_config('app.current_tenant_id', ?, true)", [$tenantId]);

            $user = User::on('pgsql_write')
                ->withoutGlobalScope('tenant')
                ->with(['roles', 'branch'])
                ->find($userId);

            $tenant = Tenant::on('pgsql_write')->find($tenantId);

            return [$user, $tenant];
        });
    }
}

