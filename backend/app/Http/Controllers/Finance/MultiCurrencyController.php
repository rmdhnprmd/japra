<?php

declare(strict_types=1);

namespace App\Http\Controllers\Finance;

use App\Actions\Finance\InterbranchConsolidationAction;
use App\Actions\Finance\ManageCurrencyAndRateAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Finance\StoreExchangeRateRequest;
use App\Http\Requests\Finance\StoreTenantCurrencyRequest;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Finance\MultiCurrencyEntitlementGuard;
use App\Services\Rbac\OperationalAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class MultiCurrencyController extends Controller
{
    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly MultiCurrencyEntitlementGuard $entitlementGuard,
        private readonly ManageCurrencyAndRateAction $currencyAction,
        private readonly InterbranchConsolidationAction $consolidationAction,
    ) {}

    public function overview(Request $request): JsonResponse
    {
        $ctx = $this->authorizeEntitled($request, ['finance.view', 'finance.journal_create'], false);
        if ($ctx instanceof JsonResponse) {
            return $ctx;
        }

        return response()->json($this->currencyAction->overview($ctx['tenant']->id));
    }

    public function listCurrencies(Request $request): JsonResponse
    {
        $ctx = $this->authorizeEntitled($request, ['finance.view', 'finance.journal_create'], false);
        if ($ctx instanceof JsonResponse) {
            return $ctx;
        }

        return response()->json(['data' => $this->currencyAction->listCurrencies($ctx['tenant']->id)]);
    }

    public function storeCurrency(StoreTenantCurrencyRequest $request): JsonResponse
    {
        $ctx = $this->authorizeEntitled($request, ['finance.journal_create'], true);
        if ($ctx instanceof JsonResponse) {
            return $ctx;
        }

        $result = $this->currencyAction->upsertCurrency($ctx['tenant']->id, (string) $ctx['actor']->id, $request->validated());

        return response()->json($result, Response::HTTP_CREATED);
    }

    public function listExchangeRates(Request $request): JsonResponse
    {
        $ctx = $this->authorizeEntitled($request, ['finance.view', 'finance.journal_create'], false);
        if ($ctx instanceof JsonResponse) {
            return $ctx;
        }

        $from = $request->query('from_currency');
        $limit = (int) $request->query('limit', 100);

        return response()->json([
            'data' => $this->currencyAction->listExchangeRates($ctx['tenant']->id, is_string($from) ? $from : null, $limit),
        ]);
    }

    public function storeExchangeRate(StoreExchangeRateRequest $request): JsonResponse
    {
        $ctx = $this->authorizeEntitled($request, ['finance.journal_create'], true);
        if ($ctx instanceof JsonResponse) {
            return $ctx;
        }

        $result = $this->currencyAction->upsertExchangeRate($ctx['tenant']->id, (string) $ctx['actor']->id, $request->validated());

        return response()->json($result, Response::HTTP_CREATED);
    }

    public function consolidation(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize($tenant, $actor, ['finance.view'], null, false, false);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'consolidation');
        }

        if (! $actor->isTenantAdmin()) {
            return response()->json([
                'error' => 'CONSOLIDATION_TENANT_SCOPE_REQUIRED',
                'message' => 'Inter-branch consolidation is restricted to tenant-wide finance roles.',
            ], Response::HTTP_FORBIDDEN);
        }

        if (($blocked = $this->entitlementGuard->check($tenant)) !== null) {
            return response()->json($blocked['body'], $blocked['http_status']);
        }

        $validated = $request->validate([
            'date_from' => ['nullable', 'date_format:Y-m-d'],
            'date_to' => $request->filled('date_from')
                ? ['nullable', 'date_format:Y-m-d', 'after_or_equal:date_from']
                : ['nullable', 'date_format:Y-m-d'],
        ]);

        $currency = (string) $request->query('currency', 'IDR');
        $dateFrom = isset($validated['date_from']) && $validated['date_from'] !== '' ? (string) $validated['date_from'] : null;
        $dateTo = isset($validated['date_to']) && $validated['date_to'] !== '' ? (string) $validated['date_to'] : null;

        $result = $this->consolidationAction->summary($tenant->id, $currency, $dateFrom, $dateTo);

        return response()->json($result['body'], $result['http_status']);
    }

    /**
     * @param  list<string>  $permissions
     * @return JsonResponse|array{actor: User, tenant: Tenant}
     */
    private function authorizeEntitled(Request $request, array $permissions, bool $isMutation): JsonResponse|array
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize($tenant, $actor, $permissions, null, $isMutation, false);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'multi_currency');
        }

        if (($blocked = $this->entitlementGuard->check($tenant)) !== null) {
            return response()->json($blocked['body'], $blocked['http_status']);
        }

        return ['actor' => $actor, 'tenant' => $tenant];
    }
}
