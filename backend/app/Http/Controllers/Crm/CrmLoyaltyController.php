<?php

declare(strict_types=1);

namespace App\Http\Controllers\Crm;

use App\Actions\Crm\ManageLoyaltyAccountAction;
use App\Actions\Crm\ManageLoyaltyTierAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Crm\MutateLoyaltyPointsRequest;
use App\Http\Requests\Crm\StoreLoyaltyTierRequest;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Crm\CrmEntitlementGuard;
use App\Services\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class CrmLoyaltyController extends Controller
{
    public function __construct(
        private readonly ManageLoyaltyTierAction $tierAction,
        private readonly ManageLoyaltyAccountAction $accountAction,
        private readonly CrmEntitlementGuard $entitlement,
        private readonly TenantContext $tenantContext,
    ) {}

    private function currentTenant(): Tenant
    {
        return Tenant::query()->findOrFail((string) $this->tenantContext->tenantId());
    }

    public function listTiers(): JsonResponse
    {
        $tenant = $this->currentTenant();
        if ($block = $this->entitlement->check($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        return response()->json(['tiers' => $this->tierAction->list($tenant)]);
    }

    public function storeTier(StoreLoyaltyTierRequest $request): JsonResponse
    {
        $tenant = $this->currentTenant();
        if ($block = $this->entitlement->check($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        /** @var User $actor */
        $actor = $request->user();

        return response()->json(
            ['tier' => $this->tierAction->create($tenant, $actor, $request->validated())],
            Response::HTTP_CREATED,
        );
    }

    public function updateTier(Request $request, string $tierId): JsonResponse
    {
        $tenant = $this->currentTenant();
        if ($block = $this->entitlement->check($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        $validated = $request->validate([
            'name' => ['nullable', 'string', 'max:100'],
            'min_lifetime_spend' => ['nullable', 'numeric', 'min:0'],
            'min_points' => ['nullable', 'integer', 'min:0'],
            'earn_rate_per_10k' => ['nullable', 'numeric', 'min:0'],
            'point_value_idr' => ['nullable', 'numeric', 'min:0'],
            'discount_pct' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'points_expiry_days' => ['nullable', 'integer', 'min:1', 'max:3650'],
            'sort_order' => ['nullable', 'integer', 'min:0'],
            'is_active' => ['nullable', 'boolean'],
        ]);

        /** @var User $actor */
        $actor = $request->user();
        $tier = $this->tierAction->update($tenant, $actor, $tierId, $validated);
        if ($tier === null) {
            return response()->json(['error' => 'TIER_NOT_FOUND'], Response::HTTP_NOT_FOUND);
        }

        return response()->json(['tier' => $tier]);
    }

    public function listAccounts(Request $request): JsonResponse
    {
        $tenant = $this->currentTenant();
        if ($block = $this->entitlement->check($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        $search = $request->query('search');

        return response()->json([
            'accounts' => $this->accountAction->listAccounts($tenant, is_string($search) ? $search : null),
        ]);
    }

    public function listLedger(Request $request): JsonResponse
    {
        $tenant = $this->currentTenant();
        if ($block = $this->entitlement->check($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        $customerId = $request->query('customer_id');

        return response()->json([
            'ledger' => $this->accountAction->listLedger($tenant, is_string($customerId) ? $customerId : null),
        ]);
    }

    public function mutatePoints(MutateLoyaltyPointsRequest $request): JsonResponse
    {
        $tenant = $this->currentTenant();
        if ($block = $this->entitlement->check($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        /** @var User $actor */
        $actor = $request->user();
        $result = $this->accountAction->mutatePoints($tenant, $actor, $request->validated());

        if (! $result['ok']) {
            return response()->json(['error' => $result['error'], 'message' => $result['message']], $result['status']);
        }

        return response()->json([
            'account' => $result['account'],
            'ledger_entry' => $result['ledger_entry'],
        ], Response::HTTP_CREATED);
    }
}
