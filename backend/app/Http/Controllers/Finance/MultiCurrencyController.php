<?php

declare(strict_types=1);

namespace App\Http\Controllers\Finance;

use App\Actions\Finance\InterbranchConsolidationAction;
use App\Actions\Finance\ManageCurrencyAndRateAction;
use App\Actions\Finance\SyncBiJisdorRatesAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Finance\StoreExchangeRateRequest;
use App\Http\Requests\Finance\StoreTenantCurrencyRequest;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Finance\FinanceDocumentPdfGenerator;
use App\Services\Finance\FinanceExportCsvGenerator;
use App\Services\Finance\MultiCurrencyEntitlementGuard;
use App\Services\Finance\TransactionCurrencyResolver;
use App\Services\Rbac\OperationalAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Symfony\Component\HttpFoundation\Response;

final class MultiCurrencyController extends Controller
{
    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly MultiCurrencyEntitlementGuard $entitlementGuard,
        private readonly ManageCurrencyAndRateAction $currencyAction,
        private readonly InterbranchConsolidationAction $consolidationAction,
        private readonly FinanceExportCsvGenerator $csvGenerator,
        private readonly FinanceDocumentPdfGenerator $pdfGenerator,
        private readonly SyncBiJisdorRatesAction $syncBiJisdorAction,
        private readonly TransactionCurrencyResolver $currencyResolver,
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

    public function resolveRate(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            $tenant,
            $actor,
            ['finance.view', 'finance.export', 'finance.journal_create', 'sales.create_order', 'purchasing.create_po'],
            null,
            false,
            false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'multi_currency');
        }

        $validated = $request->validate([
            'currency_code' => ['required', 'string', 'size:3'],
            'transaction_date' => ['nullable', 'date_format:Y-m-d'],
            'override_rate' => ['nullable', 'numeric', 'gt:0'],
        ]);

        $res = $this->currencyResolver->resolve(
            tenantId: $tenant->id,
            currencyCode: (string) $validated['currency_code'],
            transactionDate: isset($validated['transaction_date']) ? (string) $validated['transaction_date'] : null,
            overrideRate: isset($validated['override_rate']) ? (float) $validated['override_rate'] : null,
            persistFetchedRate: false,
        );

        if (! $res['ok']) {
            return response()->json(['error' => $res['error'], 'message' => $res['message']], $res['status']);
        }

        return response()->json(['data' => $res]);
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

    public function updateCurrency(Request $request, string $currencyId): JsonResponse
    {
        $ctx = $this->authorizeEntitled($request, ['finance.journal_create'], true);
        if ($ctx instanceof JsonResponse) {
            return $ctx;
        }

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:80'],
            'symbol' => ['nullable', 'string', 'max:10'],
            'decimal_places' => ['nullable', 'integer', 'min:0', 'max:6'],
        ]);

        $result = $this->currencyAction->updateCurrency($ctx['tenant']->id, (string) $ctx['actor']->id, $currencyId, $validated);
        if (! $result['ok']) {
            return response()->json(['error' => $result['error'], 'message' => $result['message']], $result['status']);
        }

        return response()->json($result['data']);
    }

    public function updateCurrencyStatus(Request $request, string $currencyId): JsonResponse
    {
        $ctx = $this->authorizeEntitled($request, ['finance.journal_create'], true);
        if ($ctx instanceof JsonResponse) {
            return $ctx;
        }

        $validated = $request->validate([
            'is_active' => ['required', 'boolean'],
        ]);

        $result = $this->currencyAction->updateCurrencyStatus($ctx['tenant']->id, (string) $ctx['actor']->id, $currencyId, (bool) $validated['is_active']);
        if (! $result['ok']) {
            return response()->json(['error' => $result['error'], 'message' => $result['message']], $result['status']);
        }

        return response()->json($result['data']);
    }

    public function updateExchangeRate(Request $request, string $rateId): JsonResponse
    {
        $ctx = $this->authorizeEntitled($request, ['finance.journal_create'], true);
        if ($ctx instanceof JsonResponse) {
            return $ctx;
        }

        $validated = $request->validate([
            'rate' => ['required', 'numeric', 'gt:0'],
            'effective_date' => ['required', 'date_format:Y-m-d'],
            'source' => ['required', 'string', 'in:MANUAL,BI_JISDOR,API'],
            'notes' => ['nullable', 'string', 'max:255'],
        ]);

        $result = $this->currencyAction->updateExchangeRate($ctx['tenant']->id, (string) $ctx['actor']->id, $rateId, $validated);
        if (! $result['ok']) {
            return response()->json(['error' => $result['error'], 'message' => $result['message']], $result['status']);
        }

        return response()->json($result['data']);
    }

    public function deleteExchangeRate(Request $request, string $rateId): JsonResponse
    {
        $ctx = $this->authorizeEntitled($request, ['finance.journal_create'], true);
        if ($ctx instanceof JsonResponse) {
            return $ctx;
        }

        $result = $this->currencyAction->deleteExchangeRate($ctx['tenant']->id, (string) $ctx['actor']->id, $rateId);
        if (! $result['ok']) {
            return response()->json(['error' => $result['error'], 'message' => $result['message']], $result['status']);
        }

        return response()->json(['deleted_id' => $result['deleted_id']]);
    }

    public function syncBiJisdor(Request $request): JsonResponse
    {
        $ctx = $this->authorizeEntitled($request, ['finance.journal_create'], true);
        if ($ctx instanceof JsonResponse) {
            return $ctx;
        }

        $validated = $request->validate([
            'effective_date' => ['nullable', 'date_format:Y-m-d'],
        ]);

        $targetDate = isset($validated['effective_date']) && $validated['effective_date'] !== ''
            ? (string) $validated['effective_date']
            : null;

        $result = $this->syncBiJisdorAction->execute(
            tenantId: $ctx['tenant']->id,
            actorId: (string) $ctx['actor']->id,
            targetDate: $targetDate,
        );

        if (! $result['ok']) {
            return response()->json(['error' => $result['error'], 'message' => $result['message']], $result['status']);
        }

        return response()->json($result['data'], Response::HTTP_OK);
    }

    public function consolidation(Request $request): JsonResponse
    {
        $resolved = $this->resolveConsolidationContext($request, ['finance.view']);
        if ($resolved instanceof JsonResponse) {
            return $resolved;
        }

        return response()->json($resolved['report'], Response::HTTP_OK);
    }

    public function consolidationCsv(Request $request): HttpResponse|JsonResponse
    {
        $resolved = $this->resolveConsolidationContext($request, ['finance.view', 'finance.export']);
        if ($resolved instanceof JsonResponse) {
            return $resolved;
        }

        $csv = $this->csvGenerator->generateConsolidation($resolved['report']);
        $currency = strtolower((string) ($resolved['report']['presentation_currency'] ?? 'idr'));
        $filename = $this->csvGenerator->buildFilename('interbranch-consolidation', null, $currency);

        return response($csv, Response::HTTP_OK, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => 'attachment; filename="'.$filename.'"',
        ]);
    }

    public function consolidationPdf(Request $request): HttpResponse|JsonResponse
    {
        $resolved = $this->resolveConsolidationContext($request, ['finance.view', 'finance.export']);
        if ($resolved instanceof JsonResponse) {
            return $resolved;
        }

        $bytes = $this->pdfGenerator->generateConsolidation($resolved['tenant'], $resolved['report']);
        $currency = strtolower((string) ($resolved['report']['presentation_currency'] ?? 'idr'));
        $filename = $this->pdfGenerator->buildFilename('interbranch-consolidation', $currency);

        return response($bytes, Response::HTTP_OK, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'attachment; filename="'.$filename.'"',
        ]);
    }

    /**
     * @param  list<string>  $permissions
     * @return JsonResponse|array{tenant: Tenant, report: array<string, mixed>}
     */
    private function resolveConsolidationContext(Request $request, array $permissions): JsonResponse|array
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize($tenant, $actor, $permissions, null, false, false);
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
        if ($result['http_status'] !== Response::HTTP_OK) {
            return response()->json($result['body'], $result['http_status']);
        }

        return [
            'tenant' => $tenant,
            'report' => $result['body'],
        ];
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
