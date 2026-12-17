<?php

declare(strict_types=1);

namespace App\Providers;

use App\Auth\TenantAwareUserProvider;
use App\Contracts\Payment\PaymentGatewayInterface;
use App\Http\Controllers\Workspace\DocumentReminderController;
use App\Models\Sanctum\PersonalAccessToken;
use App\Services\Channels\ChannelAdapterRegistry;
use App\Services\Config\ProductionConfigGuard;
use App\Services\Finance\FinanceDocumentReminderTargetResolver;
use App\Services\Finance\FinanceDocumentTraceService;
use App\Services\Finance\FinanceStageResponsibilityResolver;
use App\Services\Inventory\InventoryDocumentReminderTargetResolver;
use App\Services\Inventory\InventoryDocumentTraceService;
use App\Services\Inventory\InventoryStageResponsibilityResolver;
use App\Services\Payment\Mock\FakePaymentService;
use App\Services\Payment\Xendit\XenditPaymentService;
use App\Services\Purchasing\PurchasingDocumentReminderTargetResolver;
use App\Services\Purchasing\PurchasingDocumentTraceService;
use App\Services\Purchasing\PurchasingStageResponsibilityResolver;
use App\Services\Rbac\OperationalAccessGuard;
use App\Services\Sales\SalesDocumentReminderTargetResolver;
use App\Services\Sales\SalesDocumentTraceService;
use App\Services\Sales\SalesStageResponsibilityResolver;
use App\Services\Shared\Documents\DocumentReminderService;
use App\Services\TenantContext;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Contracts\Foundation\Application;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;
use Laravel\Sanctum\Sanctum;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->singleton(TenantContext::class);
        $this->app->singleton(ChannelAdapterRegistry::class);

        $this->app->singleton(PaymentGatewayInterface::class, function (): PaymentGatewayInterface {
            $xenditSecret = trim((string) config('services.xendit.secret_key', ''));
            if ($xenditSecret !== '') {
                return new XenditPaymentService(
                    secretKey: $xenditSecret,
                    baseUrl: (string) config('services.xendit.base_url', 'https://api.xendit.co'),
                );
            }

            if ($this->app->environment('production')) {
                throw new \RuntimeException('FakePaymentService is forbidden in production: XENDIT_SECRET_KEY must be configured.');
            }

            return new FakePaymentService;
        });

        // Cross-module Document Trace reminder target resolvers (add future modules here)
        $this->app->tag([
            PurchasingDocumentReminderTargetResolver::class,
            SalesDocumentReminderTargetResolver::class,
            FinanceDocumentReminderTargetResolver::class,
            InventoryDocumentReminderTargetResolver::class,
        ], 'document.reminder.resolvers');

        $this->app->bind(DocumentReminderController::class, static function (Application $app): DocumentReminderController {
            return new DocumentReminderController(
                reminderService: $app->make(DocumentReminderService::class),
                resolvers: $app->tagged('document.reminder.resolvers'),
            );
        });

        $this->app->bind(FinanceDocumentTraceService::class, static function (Application $app): FinanceDocumentTraceService {
            return new FinanceDocumentTraceService(
                accessGuard: $app->make(OperationalAccessGuard::class),
                stageResponsibilityResolver: $app->make(FinanceStageResponsibilityResolver::class),
                reminderService: $app->make(DocumentReminderService::class),
            );
        });

        $this->app->bind(PurchasingDocumentTraceService::class, static function (Application $app): PurchasingDocumentTraceService {
            return new PurchasingDocumentTraceService(
                accessGuard: $app->make(OperationalAccessGuard::class),
                stageResponsibilityResolver: $app->make(PurchasingStageResponsibilityResolver::class),
                reminderService: $app->make(DocumentReminderService::class),
            );
        });

        $this->app->bind(SalesDocumentTraceService::class, static function (Application $app): SalesDocumentTraceService {
            return new SalesDocumentTraceService(
                accessGuard: $app->make(OperationalAccessGuard::class),
                stageResponsibilityResolver: $app->make(SalesStageResponsibilityResolver::class),
                reminderService: $app->make(DocumentReminderService::class),
            );
        });

        $this->app->bind(InventoryDocumentTraceService::class, static function (Application $app): InventoryDocumentTraceService {
            return new InventoryDocumentTraceService(
                accessGuard: $app->make(OperationalAccessGuard::class),
                stageResponsibilityResolver: $app->make(InventoryStageResponsibilityResolver::class),
                reminderService: $app->make(DocumentReminderService::class),
            );
        });
    }

    public function boot(): void
    {
        if ($this->app->environment('production')) {
            ProductionConfigGuard::assertCurrentConfig();
        }

        Auth::provider('japra_tenant', static function (Application $app, array $config): TenantAwareUserProvider {
            return new TenantAwareUserProvider($app['hash'], (string) $config['model']);
        });

        Sanctum::usePersonalAccessTokenModel(PersonalAccessToken::class);

        // Tier 0 public security endpoints (max 3 decisions/hour/IP per Tech 08 §2 & Tech 11 §2.1)
        RateLimiter::for('tier0-public', static function (Request $request): Limit {
            return Limit::perHour(3)->by((string) $request->ip());
        });

        RateLimiter::for('tier0-public-read', static function (Request $request): Limit {
            return Limit::perMinute(30)->by((string) $request->ip());
        });

        RateLimiter::for('tier0-public-demo', static function (Request $request): Limit {
            $limit = max(1, (int) config('japra.rate_limits.public_demo_per_hour', 5));

            return Limit::perHour($limit)->by("public-demo|{$request->ip()}");
        });

        // Marketplace channel webhooks burst throttle per provider + IP (Tech 11 §1.2)
        RateLimiter::for('channel-webhooks', static function (Request $request): Limit {
            $limit = max(1, (int) config('services.channels.webhook_rate_limit_per_minute', 120));
            $provider = strtolower((string) $request->route('provider', 'unknown'));

            return Limit::perMinute($limit)->by("{$provider}|{$request->ip()}");
        });

        // Xendit payment callback burst throttle per IP (L2-NET-04)
        RateLimiter::for('xendit-webhook', static function (Request $request): Limit {
            $limit = max(1, (int) config('japra.rate_limits.xendit_webhook_per_minute', 120));

            return Limit::perMinute($limit)->by("xendit-webhook|{$request->ip()}");
        });

        // Strict brute-force rate limit for public authentication & token exchange endpoints (L2-NET-04)
        RateLimiter::for('auth-strict', static function (Request $request): Limit {
            $limit = max(1, (int) config('japra.rate_limits.auth_strict_per_minute', 30));

            return Limit::perMinute($limit)->by("auth-strict|{$request->ip()}");
        });

        // Granular Redis-backed auth rate limiters (L2-AUTH-03)
        RateLimiter::for('auth-signup', static function (Request $request): Limit {
            $limit = max(1, (int) config('japra.rate_limits.auth_signup_per_hour', 5));

            return Limit::perHour($limit)->by("auth-signup|{$request->ip()}");
        });

        RateLimiter::for('auth-password-reset', static function (Request $request): array {
            $limit = max(1, (int) config('japra.rate_limits.auth_password_reset_per_15m', 5));
            $email = strtolower(trim((string) $request->input('email', '')));

            return [
                Limit::perMinutes(15, $limit)->by("auth-pwd-reset|{$email}|{$request->ip()}"),
                Limit::perMinutes(15, $limit * 3)->by("auth-pwd-reset-ip|{$request->ip()}"),
            ];
        });

        RateLimiter::for('auth-mfa', static function (Request $request): Limit {
            $limit = max(1, (int) config('japra.rate_limits.auth_mfa_per_15m', 10));

            return Limit::perMinutes(15, $limit)->by("auth-mfa|{$request->ip()}");
        });

        RateLimiter::for('auth-handoff', static function (Request $request): Limit {
            $limit = max(1, (int) config('japra.rate_limits.auth_handoff_per_minute', 15));

            return Limit::perMinute($limit)->by("auth-handoff|{$request->ip()}");
        });

        RateLimiter::for('payslip-download', static function (Request $request): Limit {
            $actor = null;
            try {
                $actor = $request->user() ?? $request->user('web') ?? $request->user('sanctum');
            } catch (\Throwable) {
                $actor = null;
            }
            $key = ($actor !== null && isset($actor->tenant_id, $actor->id))
                ? "payslip:{$actor->tenant_id}:{$actor->id}"
                : "payslip:ip:{$request->ip()}";

            return Limit::perMinute(30)->by($key);
        });

        $resolveActor = static function (Request $request): mixed {
            try {
                return $request->user() ?? $request->user('web') ?? $request->user('sanctum');
            } catch (\Throwable) {
                return null;
            }
        };

        // Tiered API Read limiter: per-actor + per-tenant quota (L2-NET-04)
        RateLimiter::for('api-read', static function (Request $request) use ($resolveActor): array|Limit {
            $userLimit = max(1, (int) config('japra.rate_limits.api_read_per_minute', 300));
            $tenantLimit = max($userLimit, (int) config('japra.rate_limits.tenant_read_per_minute', 1200));
            $actor = $resolveActor($request);

            if ($actor !== null && isset($actor->tenant_id, $actor->id)) {
                return [
                    Limit::perMinute($userLimit)->by("read:u:{$actor->tenant_id}:{$actor->id}"),
                    Limit::perMinute($tenantLimit)->by("read:t:{$actor->tenant_id}"),
                ];
            }

            return Limit::perMinute($userLimit)->by("read:ip:{$request->ip()}");
        });

        // Tiered API Write limiter: per-actor + per-tenant quota (L2-NET-04)
        RateLimiter::for('api-write', static function (Request $request) use ($resolveActor): array|Limit {
            $userLimit = max(1, (int) config('japra.rate_limits.api_write_per_minute', 120));
            $tenantLimit = max($userLimit, (int) config('japra.rate_limits.tenant_write_per_minute', 600));
            $actor = $resolveActor($request);

            if ($actor !== null && isset($actor->tenant_id, $actor->id)) {
                return [
                    Limit::perMinute($userLimit)->by("write:u:{$actor->tenant_id}:{$actor->id}"),
                    Limit::perMinute($tenantLimit)->by("write:t:{$actor->tenant_id}"),
                ];
            }

            return Limit::perMinute($userLimit)->by("write:ip:{$request->ip()}");
        });

        // Global tiered API limiter dispatching GET/HEAD/OPTIONS to api-read and mutations to api-write
        RateLimiter::for('api-tiered', static function (Request $request) use ($resolveActor): array|Limit {
            if ($request->is('api/webhooks/*', 'api/public/*', 'api/health')) {
                return Limit::none();
            }

            $isRead = in_array(strtoupper($request->method()), ['GET', 'HEAD', 'OPTIONS'], true);
            $limiterKey = $isRead ? 'api-read' : 'api-write';
            $callback = RateLimiter::limiter($limiterKey);

            if (is_callable($callback)) {
                return $callback($request);
            }

            $actor = $resolveActor($request);
            $key = ($actor !== null && isset($actor->id)) ? (string) $actor->id : (string) $request->ip();

            return Limit::perMinute($isRead ? 300 : 120)->by($key);
        });
    }
}
