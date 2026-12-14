<?php

declare(strict_types=1);

namespace App\Providers;

use App\Auth\TenantAwareUserProvider;
use App\Contracts\Payment\PaymentGatewayInterface;
use App\Http\Controllers\Workspace\DocumentReminderController;
use App\Models\Sanctum\PersonalAccessToken;
use App\Services\Channels\ChannelAdapterRegistry;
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

        $this->app->singleton(PaymentGatewayInterface::class, static function (): PaymentGatewayInterface {
            $xenditSecret = trim((string) config('services.xendit.secret_key', ''));
            if ($xenditSecret !== '') {
                return new XenditPaymentService(
                    secretKey: $xenditSecret,
                    baseUrl: (string) config('services.xendit.base_url', 'https://api.xendit.co'),
                );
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

        // Marketplace channel webhooks burst throttle per provider + IP (Tech 11 §1.2)
        RateLimiter::for('channel-webhooks', static function (Request $request): Limit {
            $limit = max(1, (int) config('services.channels.webhook_rate_limit_per_minute', 120));
            $provider = strtolower((string) $request->route('provider', 'unknown'));

            return Limit::perMinute($limit)->by("{$provider}|{$request->ip()}");
        });
    }
}
