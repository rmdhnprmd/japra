<?php

declare(strict_types=1);

namespace App\Http\Controllers\Warehouse;

use App\Actions\Warehouse\ManageWarehouseBinAction;
use App\Actions\Warehouse\WarehouseExpiryFeedAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Warehouse\StoreWarehouseBinRequest;
use App\Models\Branch;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Inventory\InventoryExportCsvGenerator;
use App\Services\TenantContext;
use App\Services\Warehouse\WarehouseEntitlementGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Symfony\Component\HttpFoundation\Response;

final class WarehouseBinController extends Controller
{
    public function __construct(
        private readonly ManageWarehouseBinAction $binAction,
        private readonly WarehouseExpiryFeedAction $feedAction,
        private readonly WarehouseEntitlementGuard $entitlement,
        private readonly TenantContext $tenantContext,
        private readonly InventoryExportCsvGenerator $csvGenerator,
    ) {}

    private function currentTenant(): Tenant
    {
        return Tenant::query()->findOrFail((string) $this->tenantContext->tenantId());
    }

    public function overview(Request $request): JsonResponse
    {
        $tenant = $this->currentTenant();
        if ($block = $this->entitlement->check($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        $branchId = $request->query('branch_id');

        return response()->json([
            'overview' => $this->feedAction->overview($tenant, is_string($branchId) ? $branchId : null),
        ]);
    }

    public function index(Request $request): JsonResponse
    {
        $tenant = $this->currentTenant();
        if ($block = $this->entitlement->check($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        $branchId = $request->query('branch_id');
        $activeOnly = filter_var($request->query('active_only', false), FILTER_VALIDATE_BOOLEAN);

        return response()->json([
            'bins' => $this->binAction->list($tenant, is_string($branchId) ? $branchId : null, $activeOnly),
        ]);
    }

    public function exportCsv(Request $request): HttpResponse|JsonResponse
    {
        $tenant = $this->currentTenant();
        if ($block = $this->entitlement->check($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        $branchId = $request->query('branch_id');
        $branchIdStr = is_string($branchId) && $branchId !== '' ? $branchId : null;
        $activeOnly = filter_var($request->query('active_only', false), FILTER_VALIDATE_BOOLEAN);
        $search = strtolower(trim((string) $request->query('search', '')));

        $bins = $this->binAction->list($tenant, $branchIdStr, $activeOnly);
        if ($search !== '') {
            $bins = array_values(array_filter($bins, static function (array $bin) use ($search): bool {
                $haystack = strtolower(implode(' ', [
                    (string) ($bin['bin_code'] ?? ''),
                    (string) ($bin['name'] ?? ''),
                    (string) ($bin['zone'] ?? ''),
                    (string) ($bin['aisle'] ?? ''),
                    (string) ($bin['rack'] ?? ''),
                    (string) ($bin['branch_name'] ?? ''),
                ]));

                return str_contains($haystack, $search);
            }));
        }

        $branch = $branchIdStr !== null ? Branch::query()->where('tenant_id', $tenant->id)->find($branchIdStr) : null;

        return $this->csvGenerator->warehouseBinsResponse($bins, $branch);
    }

    public function store(StoreWarehouseBinRequest $request): JsonResponse
    {
        $tenant = $this->currentTenant();
        if ($block = $this->entitlement->check($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        /** @var User $actor */
        $actor = $request->user();

        return response()->json(
            ['bin' => $this->binAction->create($tenant, $actor, $request->validated())],
            Response::HTTP_CREATED,
        );
    }

    public function update(Request $request, string $binId): JsonResponse
    {
        $tenant = $this->currentTenant();
        if ($block = $this->entitlement->check($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        $validated = $request->validate([
            'name' => ['nullable', 'string', 'max:120'],
            'zone' => ['nullable', 'string', 'max:40'],
            'aisle' => ['nullable', 'string', 'max:30'],
            'rack' => ['nullable', 'string', 'max:30'],
            'level' => ['nullable', 'string', 'max:30'],
            'capacity_qty' => ['nullable', 'numeric', 'min:0'],
            'is_active' => ['nullable', 'boolean'],
        ]);

        /** @var User $actor */
        $actor = $request->user();
        $bin = $this->binAction->update($tenant, $actor, $binId, $validated);
        if ($bin === null) {
            return response()->json(['error' => 'BIN_NOT_FOUND'], Response::HTTP_NOT_FOUND);
        }

        return response()->json(['bin' => $bin]);
    }
}
