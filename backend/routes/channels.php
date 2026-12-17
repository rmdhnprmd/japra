<?php

declare(strict_types=1);

use App\Http\Middleware\ResolveHostSessionCookie;
use App\Http\Middleware\VerifyApiCsrfToken;
use App\Models\DeputyAssignment;
use App\Models\PosDevice;
use App\Models\User;
use App\Services\Rbac\OperationalAccessGuard;
use Illuminate\Broadcasting\BroadcastController;
use Illuminate\Cookie\Middleware\AddQueuedCookiesToResponse;
use Illuminate\Cookie\Middleware\EncryptCookies;
use Illuminate\Session\Middleware\StartSession;
use Illuminate\Support\Facades\Broadcast;
use Illuminate\Support\Facades\Route;
use Symfony\Component\Uid\Uuid;

// Override default Broadcast::routes() registration so VerifyApiCsrfToken stays active for cookie sessions
// while POS Bearer-authenticated requests bypass CSRF cleanly via VerifyApiCsrfToken.
Route::match(['get', 'post'], '/broadcasting/auth', [BroadcastController::class, 'authenticate'])
    ->middleware([
        ResolveHostSessionCookie::class,
        EncryptCookies::class,
        AddQueuedCookiesToResponse::class,
        StartSession::class,
        VerifyApiCsrfToken::class,
        'auth:sanctum,web',
        'tenant.scope',
        'workspace.status',
    ]);

Broadcast::channel('tenant.{tenantId}.pos-device.{deviceId}', static function (User $user, string $tenantId, string $deviceId): bool {
    if (! Uuid::isValid($tenantId) || ! Uuid::isValid($deviceId)) {
        return false;
    }

    if ($user->tenant_id !== $tenantId || strtoupper((string) $user->status) !== 'ACTIVE') {
        return false;
    }

    $headerDeviceId = trim((string) request()->header('X-POS-Device-Id', ''));
    if ($headerDeviceId !== '' && ! hash_equals($deviceId, $headerDeviceId)) {
        return false;
    }

    $device = PosDevice::query()
        ->where('tenant_id', $tenantId)
        ->where('id', $deviceId)
        ->where('status', 'ACTIVE')
        ->first(['id', 'branch_id']);

    if (! $device instanceof PosDevice) {
        return false;
    }

    $user->loadMissing('roles');
    if (! $user->isTenantAdmin() && $user->branch_id !== null && $user->branch_id !== $device->branch_id) {
        return false;
    }

    return true;
});

Broadcast::channel('tenant.{tenantId}.user.{userId}', static function (User $user, string $tenantId, string $userId): bool {
    if (! Uuid::isValid($tenantId) || ! Uuid::isValid($userId)) {
        return false;
    }

    return $user->tenant_id === $tenantId
        && $user->id === $userId
        && strtoupper((string) $user->status) === 'ACTIVE';
});

Broadcast::channel('tenant.{tenantId}.approvals', static function (User $user, string $tenantId): bool {
    if (! Uuid::isValid($tenantId)) {
        return false;
    }

    if ($user->tenant_id !== $tenantId || strtoupper((string) $user->status) !== 'ACTIVE') {
        return false;
    }

    $user->loadMissing('roles');
    if ($user->isTenantAdmin() || $user->hasRole('BRANCH_MANAGER')) {
        return true;
    }

    $hasActiveDeputy = DeputyAssignment::query()
        ->where('tenant_id', $tenantId)
        ->where('deputy_user_id', $user->id)
        ->currentlyActive()
        ->exists();

    if ($hasActiveDeputy) {
        return true;
    }

    return app(OperationalAccessGuard::class)->hasAnyPermission(
        $user,
        ['approvals.view', 'approvals.approve_level1', 'approvals.approve_level2'],
    );
});
