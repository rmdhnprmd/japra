<?php

declare(strict_types=1);

namespace App\Http\Controllers\Inventory;

use App\Actions\Inventory\UpsertProductAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Inventory\StoreProductRequest;
use App\Http\Requests\Inventory\UpdateProductRequest;
use App\Models\Branch;
use App\Models\Product;
use App\Models\ProductCategory;
use App\Services\Inventory\ProductImageService;
use App\Services\Rbac\OperationalAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

final class ProductController extends Controller
{
    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly UpsertProductAction $upsertProduct,
        private readonly ProductImageService $imageService,
    ) {}

    public function index(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['inventory.view', 'inventory.manage_products', 'purchasing.view', 'purchasing.create_po', 'sales.view'],
            requestedBranchId: $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            isMutation: false,
            requireBranch: false,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'product');
        }

        $branch = $auth['branch'];
        $search = trim((string) $request->query('q', ''));
        $categoryFilter = trim((string) $request->query('category_id', ''));

        $products = Product::query()
            ->with([
                'category:id,name,slug,icon_key',
                'uoms',
                'branchStocks' => static function ($q) use ($branch): void {
                    if ($branch instanceof Branch) {
                        $q->where('branch_id', $branch->id);
                    }
                    $q->with('branch:id,code,name');
                },
            ])
            ->where('tenant_id', $tenant->id)
            ->when($search !== '', static function ($q) use ($search): void {
                $q->where(static function ($sub) use ($search): void {
                    $sub->where('sku', 'ilike', "%{$search}%")
                        ->orWhere('name', 'ilike', "%{$search}%")
                        ->orWhere('barcode', 'ilike', "%{$search}%");
                });
            })
            ->when($categoryFilter !== '', static function ($q) use ($categoryFilter): void {
                if (strtolower($categoryFilter) === 'uncategorized') {
                    $q->whereNull('category_id');
                } elseif (Uuid::isValid($categoryFilter)) {
                    $q->where('category_id', $categoryFilter);
                } else {
                    $q->whereRaw('1 = 0');
                }
            })
            ->orderBy('sku')
            ->limit(200)
            ->get();

        return response()->json([
            'branch_id' => $branch?->id,
            'data' => $products->map(fn (Product $p): array => $this->serializeProduct($p))->values()->all(),
        ]);
    }

    public function store(StoreProductRequest $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $data = $request->validated();

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['inventory.manage_products'],
            requestedBranchId: isset($data['branch_id']) ? (string) $data['branch_id'] : null,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'product');
        }

        $sku = strtoupper(trim((string) $data['sku']));
        if (Product::query()->where('tenant_id', $tenant->id)->where('sku', $sku)->exists()) {
            return response()->json([
                'error' => 'DUPLICATE_SKU',
                'message' => "SKU {$sku} already exists in this workspace.",
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $resolved = $this->prepareVisualAttributes($tenant->id, $data);
        if (! $resolved['ok']) {
            return $resolved['response'];
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $product = $this->upsertProduct->create($tenant, $branch, $actor, $resolved['data'], $request->ip());

        return response()->json(['data' => $this->serializeProduct($product, $branch)], Response::HTTP_CREATED);
    }

    public function update(UpdateProductRequest $request, string $productId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        if (! Uuid::isValid($productId)) {
            return response()->json(['error' => 'PRODUCT_NOT_FOUND', 'message' => 'Product not found.'], Response::HTTP_NOT_FOUND);
        }

        $data = $request->validated();

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['inventory.manage_products'],
            requestedBranchId: isset($data['branch_id']) ? (string) $data['branch_id'] : null,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'product', $productId);
        }

        $product = Product::query()->where('tenant_id', $tenant->id)->find($productId);
        if (! $product instanceof Product) {
            return response()->json(['error' => 'PRODUCT_NOT_FOUND', 'message' => 'Product not found.'], Response::HTTP_NOT_FOUND);
        }

        $resolved = $this->prepareVisualAttributes($tenant->id, $data, $product);
        if (! $resolved['ok']) {
            return $resolved['response'];
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $updated = $this->upsertProduct->update($tenant, $branch, $actor, $product, $resolved['data'], $request->ip());

        return response()->json(['data' => $this->serializeProduct($updated, $branch)]);
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, data: array<string, mixed>}|array{ok: false, response: JsonResponse}
     */
    private function prepareVisualAttributes(string $tenantId, array $data, ?Product $existing = null): array
    {
        if (! empty($data['category_id'])) {
            $categoryExists = ProductCategory::query()
                ->where('tenant_id', $tenantId)
                ->where('id', (string) $data['category_id'])
                ->exists();

            if (! $categoryExists) {
                return [
                    'ok' => false,
                    'response' => response()->json([
                        'error' => 'INVALID_PRODUCT_CATEGORY',
                        'message' => 'Selected product category was not found in this workspace.',
                    ], Response::HTTP_UNPROCESSABLE_ENTITY),
                ];
            }
        }

        if (array_key_exists('image_data_url', $data)) {
            $rawImage = $data['image_data_url'] !== null ? trim((string) $data['image_data_url']) : '';
            if ($rawImage === '') {
                $data['image_data_url'] = null;
                $data['image_updated_at'] = null;
            } elseif ($existing !== null && $rawImage === $existing->image_data_url) {
                unset($data['image_data_url']);
            } else {
                $normalized = $this->imageService->normalizeProductImageDataUrl($rawImage);
                if ($normalized === null) {
                    return [
                        'ok' => false,
                        'response' => response()->json([
                            'error' => 'INVALID_PRODUCT_IMAGE',
                            'message' => 'Product image must be a valid PNG, JPEG, or WEBP file (max 2 MB, 16-4096px).',
                        ], Response::HTTP_UNPROCESSABLE_ENTITY),
                    ];
                }
                $data['image_data_url'] = $normalized;
                $data['image_updated_at'] = now();
            }
        }

        return ['ok' => true, 'data' => $data];
    }

    /**
     * @return array<string, mixed>
     */
    private function serializeProduct(Product $p, ?Branch $scopedBranch = null): array
    {
        $stocks = $scopedBranch instanceof Branch
            ? $p->branchStocks->where('branch_id', $scopedBranch->id)
            : $p->branchStocks;

        return [
            'id' => $p->id,
            'business_unit_id' => $p->business_unit_id,
            'category_id' => $p->category_id,
            'category_name' => $p->category?->name,
            'category_icon_key' => $p->category?->icon_key,
            'sku' => $p->sku,
            'barcode' => $p->barcode,
            'name' => $p->name,
            'short_description' => $p->short_description,
            'image_data_url' => $p->image_data_url,
            'base_uom' => $p->base_uom,
            'default_sell_price' => (float) $p->default_sell_price,
            'tax_rate' => (float) $p->tax_rate,
            'is_stock_tracked' => $p->is_stock_tracked,
            'is_sample_data' => $p->is_sample_data,
            'uoms' => $p->uoms->map(static fn ($u): array => [
                'id' => $u->id,
                'uom_name' => $u->uom_name,
                'conversion_to_base' => (float) $u->conversion_to_base,
                'barcode' => $u->barcode,
                'sell_price_override' => $u->sell_price_override !== null ? (float) $u->sell_price_override : null,
            ])->values()->all(),
            'stocks' => $stocks->map(static fn ($s): array => [
                'id' => $s->id,
                'branch_id' => $s->branch_id,
                'branch_code' => $s->branch?->code,
                'branch_name' => $s->branch?->name,
                'on_hand_qty' => (float) $s->on_hand_qty,
                'committed_qty' => (float) $s->committed_qty,
                'available_qty' => round((float) $s->on_hand_qty - (float) $s->committed_qty, 4),
                'in_transit_qty' => (float) $s->in_transit_qty,
                'avg_unit_cost' => (float) $s->avg_unit_cost,
                'min_reorder_level' => (float) $s->min_reorder_level,
                'rack_location' => $s->rack_location,
                'branch_sell_price_override' => $s->branch_sell_price_override !== null ? (float) $s->branch_sell_price_override : null,
                'is_low_stock' => (float) $s->min_reorder_level > 0 && (float) $s->on_hand_qty <= (float) $s->min_reorder_level,
            ])->values()->all(),
        ];
    }
}
