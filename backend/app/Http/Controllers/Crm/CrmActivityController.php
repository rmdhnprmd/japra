<?php

declare(strict_types=1);

namespace App\Http\Controllers\Crm;

use App\Actions\Crm\ManageCustomerActivityAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Crm\StoreCustomerActivityRequest;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Crm\CrmEntitlementGuard;
use App\Services\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class CrmActivityController extends Controller
{
    public function __construct(
        private readonly ManageCustomerActivityAction $activityAction,
        private readonly CrmEntitlementGuard $entitlement,
        private readonly TenantContext $tenantContext,
    ) {}

    private function currentTenant(): Tenant
    {
        return Tenant::query()->findOrFail((string) $this->tenantContext->tenantId());
    }

    public function overview(): JsonResponse
    {
        $tenant = $this->currentTenant();
        if ($block = $this->entitlement->check($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        return response()->json(['overview' => $this->activityAction->overview($tenant)]);
    }

    public function index(Request $request): JsonResponse
    {
        $tenant = $this->currentTenant();
        if ($block = $this->entitlement->check($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        $customerId = $request->query('customer_id');

        return response()->json([
            'activities' => $this->activityAction->list($tenant, is_string($customerId) ? $customerId : null),
        ]);
    }

    public function store(StoreCustomerActivityRequest $request): JsonResponse
    {
        $tenant = $this->currentTenant();
        if ($block = $this->entitlement->check($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        /** @var User $actor */
        $actor = $request->user();

        return response()->json(
            ['activity' => $this->activityAction->create($tenant, $actor, $request->validated())],
            Response::HTTP_CREATED,
        );
    }
}
