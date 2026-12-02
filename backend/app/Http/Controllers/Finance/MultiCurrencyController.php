<?php

declare(strict_types=1);

namespace App\Http\Controllers\Finance;

use App\Actions\Finance\InterbranchConsolidationAction;
use App\Actions\Finance\ManageCurrencyAndRateAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Finance\StoreExchangeRateRequest;
use App\Http\Requests\Finance\StoreTenantCurrencyRequest;
use App\Models\Tenant;
use App\Services\Finance\MultiCurrencyEntitlementGuard;
use App\Services\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class MultiCurrencyController extends Controller
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly MultiCurrencyEntitlementGuard $entitlementGuard,
        private readonly ManageCurrencyAndRateAction $currencyAction,
        private readonly InterbranchConsolidationAction $consolidationAction,
    ) {}

    public function overview(): JsonResponse
    {
        $tenant = $this->currentTenant();
        if (($blocked = $this->entitlementGuard->check($tenant)) !== null) {
            return response()->json($blocked['body'], $blocked['http_status']);
        }

        return response()->json($this->currencyAction->overview($tenant->id));
    }

    public function listCurrencies(): JsonResponse
    {
        $tenant = $this->currentTenant();
        if (($blocked = $this->entitlementGuard->check($tenant)) !== null) {
            return response()->json($blocked['body'], $blocked['http_status']);
        }

        return response()->json(['data' => $this->currencyAction->listCurrencies($tenant->id)]);
    }

    public function storeCurrency(StoreTenantCurrencyRequest $request): JsonResponse
    {
        $tenant = $this->currentTenant();
        if (($blocked = $this->entitlementGuard->check($tenant)) !== null) {
            return response()->json($blocked['body'], $blocked['http_status']);
        }

        $result = $this->currencyAction->upsertCurrency($tenant->id, (string) $request->user()->id, $request->validated());

        return response()->json($result, 201);
    }

    public function listExchangeRates(Request $request): JsonResponse
    {
        $tenant = $this->currentTenant();
        if (($blocked = $this->entitlementGuard->check($tenant)) !== null) {
            return response()->json($blocked['body'], $blocked['http_status']);
        }

        $from = $request->query('from_currency');
        $limit = (int) $request->query('limit', 100);

        return response()->json([
            'data' => $this->currencyAction->listExchangeRates($tenant->id, is_string($from) ? $from : null, $limit),
        ]);
    }

    public function storeExchangeRate(StoreExchangeRateRequest $request): JsonResponse
    {
        $tenant = $this->currentTenant();
        if (($blocked = $this->entitlementGuard->check($tenant)) !== null) {
            return response()->json($blocked['body'], $blocked['http_status']);
        }

        $result = $this->currencyAction->upsertExchangeRate($tenant->id, (string) $request->user()->id, $request->validated());

        return response()->json($result, 201);
    }

    public function consolidation(Request $request): JsonResponse
    {
        $tenant = $this->currentTenant();
        if (($blocked = $this->entitlementGuard->check($tenant)) !== null) {
            return response()->json($blocked['body'], $blocked['http_status']);
        }

        $currency = (string) $request->query('currency', 'IDR');
        $dateFrom = $request->query('date_from');
        $dateTo = $request->query('date_to');

        $result = $this->consolidationAction->summary(
            tenantId: $tenant->id,
            presentationCurrency: $currency,
            dateFrom: is_string($dateFrom) && $dateFrom !== '' ? $dateFrom : null,
            dateTo: is_string($dateTo) && $dateTo !== '' ? $dateTo : null,
        );

        return response()->json($result['body'], $result['http_status']);
    }

    private function currentTenant(): Tenant
    {
        return Tenant::query()->findOrFail($this->tenantContext->tenantId());
    }
}
