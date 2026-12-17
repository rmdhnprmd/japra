<?php

declare(strict_types=1);

namespace App\Http\Controllers\Inventory;

use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\InventoryCostLayer;
use App\Models\Product;
use App\Models\Tenant;
use App\Services\Inventory\InventoryValuationStrategy;
use App\Services\Rbac\OperationalAccessGuard;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\Pagination\OffsetPaginator;
use App\Services\Shared\Pagination\PageRequest;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

final class InventoryValuationController extends Controller
{
    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly OffsetPaginator $paginator,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    public function settings(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['inventory.view', 'finance.view', 'inventory.manage_products'],
            requestedBranchId: null,
            isMutation: false,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'inventory_valuation_settings');
        }

        $overrides = Product::query()
            ->where('tenant_id', $tenant->id)
            ->where('is_stock_tracked', true)
            ->orderBy('sku')
            ->get(['id', 'sku', 'name', 'base_uom', 'valuation_method', 'standard_cost']);

        return response()->json([
            'default_valuation_method' => strtoupper((string) ($tenant->inventory_valuation_method ?? InventoryValuationStrategy::METHOD_AVCO)),
            'supported_methods' => InventoryValuationStrategy::SUPPORTED_METHODS,
            'products' => $overrides->map(static fn (Product $p): array => [
                'id' => $p->id,
                'sku' => $p->sku,
                'name' => $p->name,
                'base_uom' => $p->base_uom,
                'valuation_method' => $p->valuation_method,
                'standard_cost' => (float) ($p->standard_cost ?? 0.0),
            ])->values()->all(),
        ]);
    }

    public function updateSettings(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['inventory.manage_products', 'system.settings.manage', 'finance.period_lock'],
            requestedBranchId: null,
            isMutation: true,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'inventory_valuation_settings');
        }

        $validated = $request->validate([
            'default_valuation_method' => ['sometimes', 'string', 'in:AVCO,FIFO,STANDARD'],
            'product_overrides' => ['sometimes', 'array', 'max:200'],
            'product_overrides.*.product_id' => ['required_with:product_overrides', 'uuid'],
            'product_overrides.*.valuation_method' => ['nullable', 'string', 'in:AVCO,FIFO,STANDARD'],
            'product_overrides.*.standard_cost' => ['nullable', 'numeric', 'min:0'],
        ]);

        DB::transaction(function () use ($tenant, $actor, $validated, $request): void {
            if (isset($validated['default_valuation_method'])) {
                $tenant->forceFill([
                    'inventory_valuation_method' => strtoupper((string) $validated['default_valuation_method']),
                ])->save();
            }

            if (! empty($validated['product_overrides']) && is_array($validated['product_overrides'])) {
                foreach ($validated['product_overrides'] as $item) {
                    $product = Product::query()
                        ->where('tenant_id', $tenant->id)
                        ->find($item['product_id']);
                    if (! $product instanceof Product) {
                        continue;
                    }
                    $updates = [];
                    if (array_key_exists('valuation_method', $item)) {
                        $updates['valuation_method'] = $item['valuation_method'] !== null && $item['valuation_method'] !== ''
                            ? strtoupper((string) $item['valuation_method'])
                            : null;
                    }
                    if (array_key_exists('standard_cost', $item) && $item['standard_cost'] !== null) {
                        $updates['standard_cost'] = number_format((float) $item['standard_cost'], 4, '.', '');
                    }
                    if ($updates !== []) {
                        $product->forceFill($updates)->save();
                    }
                }
            }

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: null,
                actorId: $actor->id,
                eventType: 'INVENTORY_VALUATION_SETTINGS_UPDATED',
                targetType: 'tenant',
                targetId: $tenant->id,
                auditMetadata: [
                    'default_valuation_method' => $tenant->inventory_valuation_method,
                    'override_count' => count($validated['product_overrides'] ?? []),
                ],
                ipAddress: $request->ip(),
            );
        });

        return response()->json([
            'default_valuation_method' => strtoupper((string) ($tenant->fresh()->inventory_valuation_method ?? InventoryValuationStrategy::METHOD_AVCO)),
            'message' => 'Inventory valuation settings updated.',
        ], Response::HTTP_OK);
    }

    public function costLayers(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['inventory.view', 'finance.view'],
            requestedBranchId: $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            isMutation: false,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'inventory_cost_layer');
        }

        /** @var ?Branch $branch */
        $branch = $auth['branch'];
        $productId = $request->query('product_id') ? trim((string) $request->query('product_id')) : null;
        $status = $request->query('status') ? strtoupper(trim((string) $request->query('status'))) : null;

        $query = InventoryCostLayer::query()
            ->with([
                'branch:id,code,name',
                'product:id,sku,name,base_uom',
                'batch:id,batch_number,expiry_date',
                'bin:id,bin_code,name',
            ])
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->when($productId !== null && $productId !== '', static function ($q) use ($productId): void {
                if (Uuid::isValid($productId)) {
                    $q->where('product_id', $productId);
                } else {
                    $q->whereRaw('1 = 0');
                }
            })
            ->when($status !== null && $status !== '' && $status !== 'ALL', static fn ($q) => $q->where('status', $status))
            ->orderByDesc('received_at')
            ->orderByDesc('created_at');

        $page = $this->paginator->paginate($query, PageRequest::fromRequest($request));

        return response()->json([
            'data' => collect($page->items())->map(static fn (InventoryCostLayer $l): array => [
                'id' => $l->id,
                'branch_id' => $l->branch_id,
                'branch_code' => $l->branch?->code,
                'branch_name' => $l->branch?->name,
                'product_id' => $l->product_id,
                'sku' => $l->product?->sku,
                'product_name' => $l->product?->name,
                'base_uom' => $l->product?->base_uom,
                'batch_id' => $l->batch_id,
                'batch_number' => $l->batch?->batch_number,
                'expiry_date' => $l->batch?->expiry_date?->toDateString(),
                'bin_id' => $l->bin_id,
                'bin_code' => $l->bin?->bin_code,
                'source_type' => $l->source_type,
                'source_id' => $l->source_id,
                'received_at' => $l->received_at?->toIso8601String(),
                'qty_original' => (float) $l->qty_original,
                'qty_remaining' => (float) $l->qty_remaining,
                'unit_cost' => (float) $l->unit_cost,
                'landed_cost_added' => (float) $l->landed_cost_added,
                'remaining_value' => round((float) $l->qty_remaining * (float) $l->unit_cost, 4),
                'status' => $l->status,
            ])->values()->all(),
            'pagination' => $this->paginator->formatMeta($page),
        ]);
    }
}
