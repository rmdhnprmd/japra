<?php

declare(strict_types=1);

namespace App\Http\Controllers\Crm;

use App\Actions\Crm\ManageVoucherAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Crm\RedeemVoucherRequest;
use App\Http\Requests\Crm\StoreVoucherRequest;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Crm\CrmEntitlementGuard;
use App\Services\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class CrmVoucherController extends Controller
{
    public function __construct(
        private readonly ManageVoucherAction $voucherAction,
        private readonly CrmEntitlementGuard $entitlement,
        private readonly TenantContext $tenantContext,
    ) {}

    private function currentTenant(): Tenant
    {
        return Tenant::query()->findOrFail((string) $this->tenantContext->tenantId());
    }

    public function index(Request $request): JsonResponse
    {
        $tenant = $this->currentTenant();
        if ($block = $this->entitlement->check($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        $activeOnly = $request->boolean('active_only');

        return response()->json([
            'vouchers' => $this->voucherAction->list($tenant, $activeOnly ? true : null),
        ]);
    }

    public function store(StoreVoucherRequest $request): JsonResponse
    {
        $tenant = $this->currentTenant();
        if ($block = $this->entitlement->check($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        /** @var User $actor */
        $actor = $request->user();

        return response()->json(
            ['voucher' => $this->voucherAction->create($tenant, $actor, $request->validated())],
            Response::HTTP_CREATED,
        );
    }

    public function validateCode(RedeemVoucherRequest $request): JsonResponse
    {
        $tenant = $this->currentTenant();
        if ($block = $this->entitlement->check($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        $data = $request->validated();
        $result = $this->voucherAction->validateVoucher(
            $tenant,
            (string) $data['code'],
            (float) $data['order_amount'],
            isset($data['customer_id']) ? (string) $data['customer_id'] : null,
        );

        if (! $result['ok']) {
            return response()->json(['error' => $result['error'], 'message' => $result['message']], $result['status']);
        }

        return response()->json(['validation' => $result]);
    }

    public function redeem(RedeemVoucherRequest $request): JsonResponse
    {
        $tenant = $this->currentTenant();
        if ($block = $this->entitlement->check($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        /** @var User $actor */
        $actor = $request->user();
        $result = $this->voucherAction->redeem($tenant, $actor, $request->validated());

        if (! $result['ok']) {
            return response()->json(['error' => $result['error'], 'message' => $result['message']], $result['status']);
        }

        return response()->json(['redemption' => $result['redemption']], Response::HTTP_CREATED);
    }
}
