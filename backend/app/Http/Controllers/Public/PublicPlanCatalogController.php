<?php

declare(strict_types=1);

namespace App\Http\Controllers\Public;

use App\Http\Controllers\Controller;
use App\Services\Billing\TenantBillingService;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;

/**
 * Public SaaS Plans Catalog endpoint for `/pricing` self-serve checkout alignment (L2-PUB-02).
 */
final class PublicPlanCatalogController extends Controller
{
    public function index(): JsonResponse
    {
        $plans = DB::connection('pgsql_read')
            ->table('plans')
            ->where('is_active', true)
            ->orderBy('monthly_price_per_branch')
            ->get()
            ->map(static function (object $row): array {
                $modules = is_string($row->included_modules)
                    ? json_decode($row->included_modules, true)
                    : $row->included_modules;
                $code = strtoupper((string) $row->code);
                $monthly = (float) $row->monthly_price_per_branch;

                return [
                    'id' => (string) $row->id,
                    'code' => $code,
                    'name' => (string) $row->name,
                    'monthly_price_per_branch' => $monthly,
                    'annual_effective_monthly_per_branch' => round($monthly * ((100 - TenantBillingService::ANNUAL_DISCOUNT_PCT) / 100), 2),
                    'max_branches' => $row->max_branches !== null ? (int) $row->max_branches : null,
                    'max_business_units' => $row->max_business_units !== null ? (int) $row->max_business_units : null,
                    'max_pos_devices_per_branch' => $row->max_pos_devices_per_branch !== null ? (int) $row->max_pos_devices_per_branch : null,
                    'included_modules' => is_array($modules) ? $modules : [],
                    'self_serve_checkout_enabled' => in_array($code, ['BASIC', 'BUSINESS'], true),
                ];
            })
            ->all();

        return response()->json([
            'plans' => $plans,
            'annual_discount_pct' => TenantBillingService::ANNUAL_DISCOUNT_PCT,
            'ppn_rate' => TenantBillingService::PPN_RATE,
            'currency' => 'IDR',
        ]);
    }
}
