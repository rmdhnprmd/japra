<?php

declare(strict_types=1);

namespace App\Http\Controllers\Finance;

use App\Actions\Finance\ManageFxRevaluationAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Finance\RunFxRevaluationRequest;
use App\Http\Requests\Finance\SettleFxTransactionRequest;
use App\Http\Requests\Finance\StoreFxTransactionRequest;
use App\Models\Tenant;
use App\Services\Finance\MultiCurrencyEntitlementGuard;
use App\Services\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class FxRevaluationController extends Controller
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly MultiCurrencyEntitlementGuard $entitlementGuard,
        private readonly ManageFxRevaluationAction $fxAction,
    ) {}

    public function listTransactions(Request $request): JsonResponse
    {
        $tenant = $this->currentTenant();
        if (($blocked = $this->entitlementGuard->check($tenant)) !== null) {
            return response()->json($blocked['body'], $blocked['http_status']);
        }

        $branchId = $request->query('branch_id');
        $status = $request->query('status');

        return response()->json([
            'data' => $this->fxAction->listTransactions(
                $tenant->id,
                is_string($branchId) ? $branchId : null,
                is_string($status) ? $status : null,
            ),
        ]);
    }

    public function storeTransaction(StoreFxTransactionRequest $request): JsonResponse
    {
        $tenant = $this->currentTenant();
        if (($blocked = $this->entitlementGuard->check($tenant)) !== null) {
            return response()->json($blocked['body'], $blocked['http_status']);
        }

        $result = $this->fxAction->createTransaction($tenant->id, (string) $request->user()->id, $request->validated());

        return response()->json($result['body'], $result['http_status']);
    }

    public function settleTransaction(SettleFxTransactionRequest $request, string $transactionId): JsonResponse
    {
        $tenant = $this->currentTenant();
        if (($blocked = $this->entitlementGuard->check($tenant)) !== null) {
            return response()->json($blocked['body'], $blocked['http_status']);
        }

        $result = $this->fxAction->settleTransaction(
            tenantId: $tenant->id,
            actorId: (string) $request->user()->id,
            transactionId: $transactionId,
            data: $request->validated(),
            idempotencyKey: $request->header('Idempotency-Key'),
        );

        return response()->json($result['body'], $result['http_status']);
    }

    public function listRevaluations(Request $request): JsonResponse
    {
        $tenant = $this->currentTenant();
        if (($blocked = $this->entitlementGuard->check($tenant)) !== null) {
            return response()->json($blocked['body'], $blocked['http_status']);
        }

        $branchId = $request->query('branch_id');

        return response()->json([
            'data' => $this->fxAction->listRevaluationRuns($tenant->id, is_string($branchId) ? $branchId : null),
        ]);
    }

    public function runRevaluation(RunFxRevaluationRequest $request): JsonResponse
    {
        $tenant = $this->currentTenant();
        if (($blocked = $this->entitlementGuard->check($tenant)) !== null) {
            return response()->json($blocked['body'], $blocked['http_status']);
        }

        $result = $this->fxAction->runRevaluation(
            tenantId: $tenant->id,
            actorId: (string) $request->user()->id,
            data: $request->validated(),
            idempotencyKey: $request->header('Idempotency-Key'),
        );

        return response()->json($result['body'], $result['http_status']);
    }

    private function currentTenant(): Tenant
    {
        return Tenant::query()->findOrFail($this->tenantContext->tenantId());
    }
}
