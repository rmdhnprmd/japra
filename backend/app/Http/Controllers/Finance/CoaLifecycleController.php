<?php

declare(strict_types=1);

namespace App\Http\Controllers\Finance;

use App\Actions\Finance\ManageCoaLifecycleAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Finance\UpdateCoaAccountRequest;
use App\Http\Requests\Finance\UpdateCoaStatusRequest;
use App\Http\Resources\Finance\CoaResource;
use App\Models\ChartOfAccount;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Rbac\OperationalAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class CoaLifecycleController extends Controller
{
    /** @var list<string> */
    private const MUTATION_PERMISSIONS = ['finance.journal_create', 'finance.period_lock'];

    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly ManageCoaLifecycleAction $lifecycle,
    ) {}

    public function update(UpdateCoaAccountRequest $request, string $accountId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $data = $request->validated();

        $resolved = $this->authorizeAndResolveAccount($request, $tenant, $actor, $accountId, $data['branch_id'] ?? null);
        if ($resolved instanceof JsonResponse) {
            return $resolved;
        }

        $result = $this->lifecycle->updateAccount($tenant, $actor, $resolved, $data, $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'chart_of_account', $accountId);
        }

        return response()->json([
            'data' => CoaResource::formatAccount($result['account'], $result['is_used']),
        ]);
    }

    public function updateStatus(UpdateCoaStatusRequest $request, string $accountId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $data = $request->validated();

        $resolved = $this->authorizeAndResolveAccount($request, $tenant, $actor, $accountId);
        if ($resolved instanceof JsonResponse) {
            return $resolved;
        }

        $result = $this->lifecycle->updateStatus($tenant, $actor, $resolved, (bool) $data['is_active'], $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'chart_of_account', $accountId);
        }

        return response()->json([
            'data' => CoaResource::formatAccount($result['account'], $result['is_used']),
        ]);
    }

    public function destroy(Request $request, string $accountId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);

        $resolved = $this->authorizeAndResolveAccount($request, $tenant, $actor, $accountId);
        if ($resolved instanceof JsonResponse) {
            return $resolved;
        }

        $result = $this->lifecycle->deleteAccount($tenant, $actor, $resolved, $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'chart_of_account', $accountId);
        }

        return response()->json([
            'message' => 'Chart of Account deleted.',
            'deleted_id' => $result['deleted_id'],
        ]);
    }

    private function authorizeAndResolveAccount(
        Request $request,
        Tenant $tenant,
        User $actor,
        string $accountId,
        mixed $targetBranchId = null,
    ): ChartOfAccount|JsonResponse {
        $baseAuth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: self::MUTATION_PERMISSIONS,
            requestedBranchId: null,
            isMutation: true,
            requireBranch: false,
        );
        if (! $baseAuth['ok']) {
            return $this->respondFailure($baseAuth, $request, $actor, 'chart_of_account', $accountId);
        }

        $account = ChartOfAccount::query()
            ->where('tenant_id', $tenant->id)
            ->find($accountId);

        if (! $account instanceof ChartOfAccount) {
            return response()->json([
                'error' => 'COA_NOT_FOUND',
                'message' => 'Chart of Account not found.',
            ], Response::HTTP_NOT_FOUND);
        }

        $branchIdsToCheck = array_filter([
            $account->branch_id,
            is_string($targetBranchId) && $targetBranchId !== '' ? $targetBranchId : null,
        ]);

        foreach (array_unique($branchIdsToCheck) as $branchId) {
            $branchAuth = $this->accessGuard->authorize(
                tenant: $tenant,
                actor: $actor,
                requiredPermissions: self::MUTATION_PERMISSIONS,
                requestedBranchId: $branchId,
                isMutation: true,
                requireBranch: true,
            );
            if (! $branchAuth['ok']) {
                return $this->respondFailure($branchAuth, $request, $actor, 'chart_of_account', $accountId);
            }
        }

        return $account;
    }
}
