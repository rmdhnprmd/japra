<?php

declare(strict_types=1);

use App\Models\PosDevice;
use App\Models\User;
use Illuminate\Support\Facades\Broadcast;

Broadcast::channel('tenant.{tenantId}.pos-device.{deviceId}', static function (User $user, string $tenantId, string $deviceId): bool {
    if ($user->tenant_id !== $tenantId) {
        return false;
    }

    return PosDevice::query()
        ->where('tenant_id', $tenantId)
        ->where('id', $deviceId)
        ->where('status', 'ACTIVE')
        ->exists();
});

Broadcast::channel('tenant.{tenantId}.user.{userId}', static function (User $user, string $tenantId, string $userId): bool {
    return $user->tenant_id === $tenantId && $user->id === $userId;
});
