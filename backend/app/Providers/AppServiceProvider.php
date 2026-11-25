<?php

declare(strict_types=1);

namespace App\Providers;

use App\Auth\TenantAwareUserProvider;
use App\Models\Sanctum\PersonalAccessToken;
use App\Services\TenantContext;
use Illuminate\Contracts\Foundation\Application;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\ServiceProvider;
use Laravel\Sanctum\Sanctum;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->singleton(TenantContext::class);
    }

    public function boot(): void
    {
        Auth::provider('japra_tenant', static function (Application $app, array $config): TenantAwareUserProvider {
            return new TenantAwareUserProvider($app['hash'], (string) $config['model']);
        });

        Sanctum::usePersonalAccessTokenModel(PersonalAccessToken::class);
    }
}
