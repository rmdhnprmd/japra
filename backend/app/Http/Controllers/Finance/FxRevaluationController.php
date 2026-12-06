<?php

declare(strict_types=1);

namespace App\Http\Controllers\Finance;

use App\Actions\Finance\ManageFxRevaluationAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Finance\RunFxRevaluationRequest;
use App\Http\Requests\Finance\SettleFxTransactionRequest;
use App\Http\Requests\Finance\StoreFxTransactionRequest;
use App\Models\Branch;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Finance\MultiCurrencyEntitlementGuard;
use App\Services\Rbac\OperationalAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

final class FxRevaluationController extends Controller
{
    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly MultiCurrencyEntitlementGuard $entitlementGuard,
        private readonly ManageFxRevaluationAction $fxAction,
    ) {}

    public function listTransactions(Request $request): JsonResponse
    {
        $branchIdParam = $request->query('branch_id') ? (string) $request->query('branch_id') : null;
        $ctx = $this->authorizeEntitled($request, ['finance.view', 'finance.journal_create'], $branchIdParam, false, false, 'fx_transaction');
        if ($ctx instanceof JsonResponse) {
            return $ctx;
        }

        $branchId = $ctx['branch'] instanceof Branch ? $ctx['branch']->id : null;
        $status = $request->query('status');

        return response()->json([
            'data' => $this->fxAction->listTransactions($ctx['tenant']->id, $branchId, is_string($status) ? $status : null),
        ]);
    }

    public function storeTransaction(StoreFxTransactionRequest $request): JsonResponse
    {
        $data = $request->validated();
        $branchIdParam = isset($data['branch_id']) ? (string) $data['branch_id'] : null;
        $ctx = $this->authorizeEntitled($request, ['finance.journal_create'], $branchIdParam, true, true, 'fx_transaction');
        if ($ctx instanceof JsonResponse) {
            return $ctx;
        }

        /** @var Branch $branch */
        $branch = $ctx['branch'];
        $data['branch_id'] = $branch->id;
        $result = $this->fxAction->createTransaction($ctx['tenant']->id, (string) $ctx['actor']->id, $data);

        return response()->json($result['body'], $result['http_status']);
    }

    public function settleTransaction(SettleFxTransactionRequest $request, string $transactionId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $tx = DB::table('fx_transactions')->where('tenant_id', $tenant->id)->where('id', $transactionId)->first(['id', 'branch_id']);
        $ctx = $this->authorizeEntitled($request, ['finance.journal_create'], $tx !== null ? (string) $tx->branch_id : null, true, false, 'fx_transaction');
        if ($ctx instanceof JsonResponse) {
            return $ctx;
        }
        if ($tx === null) {
            return response()->json(['error' => 'FX_TRANSACTION_NOT_FOUND', 'message' => 'FX transaction not found.'], Response::HTTP_NOT_FOUND);
        }

        $result = $this->fxAction->settleTransaction($tenant->id, (string) $actor->id, (string) $tx->id, $request->validated(), $request->header('Idempotency-Key'));

        return response()->json($result['body'], $result['http_status']);
    }

    public function listRevaluations(Request $request): JsonResponse
    {
        $branchIdParam = $request->query('branch_id') ? (string) $request->query('branch_id') : null;
        $ctx = $this->authorizeEntitled($request, ['finance.view', 'finance.journal_create'], $branchIdParam, false, false, 'fx_revaluation');
        if ($ctx instanceof JsonResponse) {
            return $ctx;
        }

        return response()->json(['data' => $this->fxAction->listRevaluationRuns($ctx['tenant']->id, $ctx['branch'] instanceof Branch ? $ctx['branch']->id : null)]);
    }

    public function runRevaluation(RunFxRevaluationRequest $request): JsonResponse
    {
        $data = $request->validated();
        $ctx = $this->authorizeEntitled($request, ['finance.journal_create'], isset($data['branch_id']) ? (string) $data['branch_id'] : null, true, true, 'fx_revaluation');
        if ($ctx instanceof JsonResponse) {
            return $ctx;
        }

        /** @var Branch $branch */
        $branch = $ctx['branch'];
        $data['branch_id'] = $branch->id;
        $result = $this->fxAction->runRevaluation($ctx['tenant']->id, (string) $ctx['actor']->id, $data, $request->header('Idempotency-Key'));

        return response()->json($result['body'], $result['http_status']);
    }

    /**
     * @param  list<string>  $permissions
     * @return JsonResponse|array{actor: User, tenant: Tenant, branch: ?Branch}
     */
    private function authorizeEntitled(Request $request, array $permissions, ?string $requestedBranchId, bool $isMutation, bool $requireBranch, string $resourceType): JsonResponse|array
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize($tenant, $actor, $permissions, $requestedBranchId, $isMutation, $requireBranch);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, $resourceType);
        }

        if (($blocked = $this->entitlementGuard->check($tenant)) !== null) {
            return response()->json($blocked['body'], $blocked['http_status']);
        }

        return ['actor' => $actor, 'tenant' => $tenant, 'branch' => $auth['branch']];
    }
}
