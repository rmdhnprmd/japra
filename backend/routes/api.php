<?php

declare(strict_types=1);

use App\Http\Controllers\Auth\PlatformAuthController;
use App\Http\Controllers\Auth\TenantAuthController;
use App\Http\Controllers\Onboarding\OnboardingController;
use Illuminate\Support\Facades\Route;

// Public health probe
Route::get('/health', static fn () => response()->json([
    'status' => 'ok',
    'service' => 'japra-erp-api',
    'timestamp' => now()->toIso8601String(),
]));

// Path 1 & Path 2: Tenant Portal Authentication (app.japra.com)
Route::prefix('auth')->group(function (): void {
    Route::post('/signup', [TenantAuthController::class, 'signup']);
    Route::post('/exchange-handoff', [TenantAuthController::class, 'exchangeHandoff']);
    Route::post('/login/email', [TenantAuthController::class, 'loginEmail']);
    Route::post('/login/staff', [TenantAuthController::class, 'loginStaff']);
    Route::post('/mfa/verify', [TenantAuthController::class, 'verifyMfa']);
    Route::post('/mfa/activate', [TenantAuthController::class, 'activateMfa']);
    Route::post('/mfa/skip-trial', [TenantAuthController::class, 'skipTrialMfa']);
    Route::post('/forgot-password', [TenantAuthController::class, 'forgotPassword']);

    Route::middleware(['auth:sanctum,web', 'tenant.scope'])->group(function (): void {
        Route::get('/me', [TenantAuthController::class, 'me']);
        Route::post('/logout', [TenantAuthController::class, 'logout']);
        Route::post('/pos-handoff', [TenantAuthController::class, 'issuePosHandoff']);
    });
});

// Tenant Onboarding Wizard (7-step Strict / 6-step Light 1-Approver) + Sample Data Purge
Route::prefix('onboarding')
    ->middleware(['auth:sanctum,web', 'tenant.scope'])
    ->group(function (): void {
        Route::get('/state', [OnboardingController::class, 'state']);
        Route::put('/step-1', [OnboardingController::class, 'step1']);
        Route::put('/step-2', [OnboardingController::class, 'step2']);
        Route::put('/step-3', [OnboardingController::class, 'step3']);
        Route::put('/step-4', [OnboardingController::class, 'step4']);
        Route::put('/step-5', [OnboardingController::class, 'step5']);
        Route::put('/step-6', [OnboardingController::class, 'step6']);
        Route::post('/launch', [OnboardingController::class, 'launch']);
        Route::delete('/sample-data', [OnboardingController::class, 'purgeSampleData']);
    });

// Path 3: Isolated Super Admin Platform Console (admin.japra.com ONLY)
Route::prefix('platform/auth')
    ->middleware(['platform.host'])
    ->group(function (): void {
        Route::post('/login', [PlatformAuthController::class, 'login']);
        Route::post('/mfa/verify', [PlatformAuthController::class, 'verifyMfa']);

        Route::middleware(['platform.auth'])->group(function (): void {
            Route::get('/me', [PlatformAuthController::class, 'me']);
            Route::post('/logout', [PlatformAuthController::class, 'logout']);
        });
    });

