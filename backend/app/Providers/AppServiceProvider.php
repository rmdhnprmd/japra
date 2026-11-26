<?php

declare(strict_types=1);

namespace App\Providers;

use App\Auth\TenantAwareUserProvider;
use App\Contracts\Payment\PaymentGatewayInterface;
use App\Models\Sanctum\PersonalAccessToken;
use App\Services\Payment\Mock\FakePaymentService;
use App\Services\Payment\Xendit\XenditPaymentService;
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
    }
}
