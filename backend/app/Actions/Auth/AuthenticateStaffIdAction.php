<?php

declare(strict_types=1);

namespace App\Actions\Auth;

use App\Data\StructuredBlockPayload;
use App\Enums\RuleCode;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Auth\PostLoginRouter;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;
use Symfony\Component\HttpFoundation\Response;

/**
 * Path 2 Authentication: Non-email Branch Staff (Cashier & Warehouse Staff)
 * using (tenant_slug + staff_id/username + password/pos_pin) via app_auth_lookup (PRD 12 §2.1).
 */
final class AuthenticateStaffIdAction
{
    public function __construct(
        private readonly PostLoginRouter $router,
    ) {}

    /**
     * @return array{http_status: int, body: array<string, mixed>}
     */
    public function execute(
        Request $request,
        string $tenantSlug,
        string $identifier,
        string $credentialMode,
        string $credential,
    ): array {
        $normalizedSlug = strtolower(trim($tenantSlug));
        $normalizedId = strtolower(trim($identifier));

        // Composite rate limiter key: (identifier + tenant_slug + IP) so branch IP is never blanket-blocked (PRD 12 §2.1)
        $rateKey = 'auth:staff:'.sha1("{$normalizedId}|{$normalizedSlug}|{$request->ip()}");

        if (RateLimiter::tooManyAttempts($rateKey, 5)) {
            $seconds = RateLimiter::availableIn($rateKey);

            return [
                'http_status' => Response::HTTP_TOO_MANY_REQUESTS,
                'body' => [
                    'status' => 'error',
                    'code' => 'RATE_LIMIT_EXCEEDED',
                    'message' => 'Too many failed attempts for this Staff ID. Rate limiting is scoped per (Staff ID + Workspace + IP) so other branch counters remain unaffected.',
                    'retry_after_seconds' => $seconds,
                    'meta' => [
                        'scope' => "{$identifier} · {$normalizedSlug}",
                    ],
                ],
            ];
        }

        // 1. Pre-RLS lookup on tenants & users via app_auth_lookup
        $lookupTenant = DB::connection('pgsql_auth_lookup')
            ->table('tenants')
            ->select(['id', 'slug', 'status'])
            ->whereRaw('LOWER(slug) = ?', [$normalizedSlug])
            ->first();

        if ($lookupTenant === null) {
            RateLimiter::hit($rateKey, 900);

            return [
                'http_status' => Response::HTTP_UNAUTHORIZED,
                'body' => [
                    'status' => 'error',
                    'code' => 'INVALID_CREDENTIALS',
                    'message' => 'Invalid workspace code, staff ID, or credential.',
                ],
            ];
        }

        $lookupUser = DB::connection('pgsql_auth_lookup')
            ->table('users')
            ->select([
                'id',
                'tenant_id',
                'branch_id',
                'username',
                'staff_id',
                'password_hash',
                'pos_pin_hash',
                'context_version',
                'status',
            ])
            ->where('tenant_id', $lookupTenant->id)
            ->where(static function ($query) use ($normalizedId): void {
                $query->whereRaw('LOWER(staff_id) = ?', [$normalizedId])
                    ->orWhereRaw('LOWER(username) = ?', [$normalizedId]);
            })
            ->first();

        if ($lookupUser === null) {
            RateLimiter::hit($rateKey, 900);

            return [
                'http_status' => Response::HTTP_UNAUTHORIZED,
                'body' => [
                    'status' => 'error',
                    'code' => 'INVALID_CREDENTIALS',
                    'message' => 'Invalid workspace code, staff ID, or credential.',
                ],
            ];
        }

        $storedHash = $credentialMode === 'pos_pin'
            ? (string) ($lookupUser->pos_pin_hash ?? '')
            : (string) ($lookupUser->password_hash ?? '');

        if ($storedHash === '' || ! Hash::check($credential, $storedHash)) {
            RateLimiter::hit($rateKey, 900);

            return [
                'http_status' => Response::HTTP_UNAUTHORIZED,
                'body' => [
                    'status' => 'error',
                    'code' => 'INVALID_CREDENTIALS',
                    'message' => 'Invalid workspace code, staff ID, or credential.',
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
                    'message' => 'Your staff account is currently inactive. Please contact your Branch Manager or Tenant Admin.',
                ],
            ];
        }

        // 2. Load full tenant-scoped user via app_runtime under FORCE RLS
        $conn = DB::connection('pgsql_write');
        /** @var array{0: ?User, 1: ?Tenant} $loaded */
        $loaded = $conn->transaction(static function () use ($conn, $lookupTenant, $lookupUser): array {
            $conn->statement("SELECT set_config('app.current_tenant_id', ?, true)", [(string) $lookupTenant->id]);

            $user = User::on('pgsql_write')
                ->withoutGlobalScope('tenant')
                ->with(['roles', 'branch'])
                ->find((string) $lookupUser->id);

            $tenant = Tenant::on('pgsql_write')->find((string) $lookupTenant->id);

            return [$user, $tenant];
        });

        [$user, $tenant] = $loaded;

        if ($user === null || $tenant === null) {
            return [
                'http_status' => Response::HTTP_UNAUTHORIZED,
                'body' => [
                    'status' => 'error',
                    'code' => 'INVALID_CREDENTIALS',
                    'message' => 'Invalid workspace code, staff ID, or credential.',
                ],
            ];
        }

        // 3. Hard Suspended / Archived Branch block (PRD 12 §2.3)
        if ($tenant->status === 'HARD_SUSPENDED' || $user->branch?->status === 'ARCHIVED') {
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

        $routing = $this->router->resolve($user, $tenant);

        // Non-cashier branch staff (e.g., Warehouse Staff) establish an ERP session cookie
        if (! $user->isPureCashier()) {
            Auth::guard('web')->login($user);
            $request->session()->regenerate();
            $request->session()->put('auth_tenant_id', $tenant->id);
            $request->session()->put('auth_context_version', (int) $user->context_version);
        }

        return [
            'http_status' => Response::HTTP_OK,
            'body' => [
                'status' => 'authenticated',
                'routing' => $routing,
            ],
        ];
    }
}

