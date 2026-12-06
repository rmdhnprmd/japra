<?php

declare(strict_types=1);

namespace App\Services\Assets;

use App\Models\Tenant;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Verifies whether a tenant is entitled to the Asset & Maintenance add-on (ASSET_MAINTENANCE).
 */
final class AssetEntitlementGuard
{
    public const string MODULE_CODE = 'ASSET_MAINTENANCE';

    /**
     * @return ?array{http_status: int, body: array<string, mixed>}
     */
    public function check(Tenant $tenant): ?array
    {
        if (strtoupper((string) $tenant->status) === 'TRIAL') {
            return null;
        }

        if (in_array(strtoupper((string) $tenant->subscription_tier), ['BUSINESS', 'ENTERPRISE', 'CUSTOM'], true)) {
            return null;
        }

        $entitled = DB::table('tenant_module_entitlements')
            ->where('tenant_id', $tenant->id)
            ->where('module_code', self::MODULE_CODE)
            ->where('is_enabled', true)
            ->where(static function ($query): void {
                $query->whereNull('expires_at')->orWhere('expires_at', '>', now());
            })
            ->exists();

        if ($entitled) {
            return null;
        }

        return [
            'http_status' => Response::HTTP_FORBIDDEN,
            'body' => [
                'error' => 'MODULE_NOT_IN_PLAN',
                'rule_code' => 'MODULE_NOT_IN_PLAN',
                'module' => self::MODULE_CODE,
                'message' => 'Asset & Maintenance requires Trial, Business, Enterprise, Custom plan, or active ASSET_MAINTENANCE entitlement.',
            ],
        ];
    }
}
