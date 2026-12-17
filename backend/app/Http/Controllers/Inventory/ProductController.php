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
use App\Models\Tenant;
use App\Services\Inventory\InventoryExportCsvGenerator;
use App\Services\Inventory\ProductImageService;
use App\Services\Rbac\OperationalAccessGuard;
use App\Services\Shared\Pagination\OffsetPaginator;
use App\Services\Shared\Pagination\PageRequest;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

final class ProductController extends Controller
{
    private const LIST_PERMISSIONS = ['inventory.view', 'inventory.manage_products', 'purchasing.view', 'purchasing.create_po', 'sales.view'];

    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly UpsertProductAction $upsertProduct,
        private readonly ProductImageService $imageService,
        private readonly OffsetPaginator $paginator,
        private readonly InventoryExportCsvGenerator $csvGenerator,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $ctx = $this->authorizeList($request);
        if ($ctx instanceof JsonResponse) {
            return $ctx;
        }
        [$tenant, $branch] = $ctx;
        $prepared = $this->prepareListQueries($request, $tenant, $branch);
        $query = $prepared['query'];
        $activeBaseQuery = $prepared['active_base'];
        $archivedBaseQuery = $prepared['archived_base'];
        $stockAgg = $prepared['stock_agg'];

        if ($request->query->has('page') || $request->query->has('per_page')) {
            $countsRow = (clone $activeBaseQuery)
                ->toBase()
                ->selectRaw('COUNT(*) as all_count')
                ->selectRaw('SUM(CASE WHEN products.is_stock_tracked = true AND COALESCE(stock_agg.has_low_stock, false) = true THEN 1 ELSE 0 END) as low_stock_count')
                ->selectRaw('SUM(CASE WHEN products.is_stock_tracked = true AND COALESCE(stock_agg.total_on_hand, 0) <= 0 THEN 1 ELSE 0 END) as out_of_stock_count')
                ->selectRaw('SUM(CASE WHEN COALESCE(stock_agg.total_in_transit, 0) > 0 THEN 1 ELSE 0 END) as in_transit_count')
                ->selectRaw('SUM(CASE WHEN products.is_stock_tracked = false THEN 1 ELSE 0 END) as non_stock_count')
                ->first();

            $archivedCount = (clone $archivedBaseQuery)->toBase()->count();

            $statusCounts = [
                'ALL' => (int) ($countsRow->all_count ?? 0),
                'LOW_STOCK' => (int) ($countsRow->low_stock_count ?? 0),
                'OUT_OF_STOCK' => (int) ($countsRow->out_of_stock_count ?? 0),
                'IN_TRANSIT' => (int) ($countsRow->in_transit_count ?? 0),
                'NON_STOCK' => (int) ($countsRow->non_stock_count ?? 0),
                'ARCHIVED' => (int) $archivedCount,
            ];

            $summaryRow = Product::query()
                ->where('products.tenant_id', $tenant->id)
                ->leftJoinSub($stockAgg, 'stock_agg', 'stock_agg.product_id', '=', 'products.id')
                ->toBase()
                ->selectRaw('COUNT(*) as active_skus')
                ->selectRaw('SUM(CASE WHEN products.is_stock_tracked = true THEN 1 ELSE 0 END) as tracked_skus')
                ->selectRaw('SUM(CASE WHEN products.is_stock_tracked = false THEN 1 ELSE 0 END) as non_stock_skus')
                ->selectRaw('COALESCE(SUM(CASE WHEN products.is_stock_tracked = true THEN COALESCE(stock_agg.total_stock_value, 0) ELSE 0 END), 0) as total_stock_value')
                ->selectRaw('SUM(CASE WHEN products.is_stock_tracked = true AND COALESCE(stock_agg.total_on_hand, 0) > 0 AND COALESCE(stock_agg.has_low_stock, false) = false THEN 1 ELSE 0 END) as healthy_skus')
                ->selectRaw('SUM(CASE WHEN products.is_stock_tracked = true AND (COALESCE(stock_agg.total_on_hand, 0) <= 0 OR COALESCE(stock_agg.has_low_stock, false) = true) THEN 1 ELSE 0 END) as at_risk_skus')
                ->selectRaw('SUM(CASE WHEN products.is_stock_tracked = true AND COALESCE(stock_agg.has_low_stock, false) = true THEN 1 ELSE 0 END) as low_stock_skus')
                ->selectRaw('SUM(CASE WHEN products.is_stock_tracked = true AND COALESCE(stock_agg.total_on_hand, 0) <= 0 THEN 1 ELSE 0 END) as out_of_stock_skus')
                ->selectRaw('SUM(CASE WHEN COALESCE(stock_agg.total_in_transit, 0) > 0 THEN 1 ELSE 0 END) as in_transit_skus')
                ->selectRaw('COALESCE(SUM(COALESCE(stock_agg.total_in_transit_value, 0)), 0) as in_transit_value')
                ->first();

            $summary = [
                'active_skus' => (int) ($summaryRow->active_skus ?? 0),
                'tracked_skus' => (int) ($summaryRow->tracked_skus ?? 0),
                'non_stock_skus' => (int) ($summaryRow->non_stock_skus ?? 0),
                'total_stock_value' => round((float) ($summaryRow->total_stock_value ?? 0), 2),
                'healthy_skus' => (int) ($summaryRow->healthy_skus ?? 0),
                'at_risk_skus' => (int) ($summaryRow->at_risk_skus ?? 0),
                'low_stock_skus' => (int) ($summaryRow->low_stock_skus ?? 0),
                'out_of_stock_skus' => (int) ($summaryRow->out_of_stock_skus ?? 0),
                'in_transit_skus' => (int) ($summaryRow->in_transit_skus ?? 0),
                'in_transit_value' => round((float) ($summaryRow->in_transit_value ?? 0), 2),
            ];

            $page = $this->paginator->paginate($query, PageRequest::fromRequest($request), ['products.*']);
            $items = collect($page->items());

            return response()->json([
                'branch_id' => $branch?->id,
                'data' => $items->map(fn (Product $p): array => $this->serializeProduct($p))->values()->all(),
                'pagination' => $this->paginator->formatMeta($page),
                'status_counts' => $statusCounts,
                'summary' => $summary,
            ]);
        }

        $products = $query->select('products.*')->limit(200)->get();

        return response()->json([
            'branch_id' => $branch?->id,
            'data' => $products->map(fn (Product $p): array => $this->serializeProduct($p, $branch))->values()->all(),
        ]);
    }

    public function exportCsv(Request $request): HttpResponse|JsonResponse
    {
        $ctx = $this->authorizeList($request);
        if ($ctx instanceof JsonResponse) {
            return $ctx;
        }
        [$tenant, $branch] = $ctx;
        $prepared = $this->prepareListQueries($request, $tenant, $branch);
        $products = $prepared['query']->select('products.*')->limit(5000)->get();
        $rows = $products->map(fn (Product $p): array => $this->serializeProduct($p, $branch))->values()->all();

        return $this->csvGenerator->productsResponse($rows, $branch);
    }

    /**
     * @return array{0: Tenant, 1: ?Branch}|JsonResponse
     */
    private function authorizeList(Request $request): array|JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: self::LIST_PERMISSIONS,
            requestedBranchId: $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            isMutation: false,
            requireBranch: false,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'product');
        }

        return [$tenant, $auth['branch'] instanceof Branch ? $auth['branch'] : null];
    }

    /**
     * @return array{
     *   query: Builder<Product>,
     *   active_base: Builder<Product>,
     *   archived_base: Builder<Product>,
     *   stock_agg: \Illuminate\Database\Query\Builder
     * }
     */
    private function prepareListQueries(Request $request, Tenant $tenant, ?Branch $branch): array
    {
        $search = trim((string) $request->query('q', ''));
        $categoryFilter = trim((string) $request->query('category_id', ''));
        $statusFilter = strtoupper(trim((string) $request->query('status', '')));
        if ($statusFilter === '' || $statusFilter === 'ALL') {
            $statusFilter = null;
        }
        $sortKey = strtolower(trim((string) $request->query('sort', '')));
        $sortDir = strtolower(trim((string) $request->query('dir', 'asc'))) === 'desc' ? 'desc' : 'asc';

        $stockAgg = DB::table('branch_product_stocks')
            ->select('product_id')
            ->selectRaw('COUNT(*) as branch_count')
            ->selectRaw('COALESCE(SUM(on_hand_qty), 0) as total_on_hand')
            ->selectRaw('COALESCE(SUM(in_transit_qty), 0) as total_in_transit')
            ->selectRaw('COALESCE(SUM(CASE WHEN on_hand_qty > 0 THEN on_hand_qty * avg_unit_cost ELSE 0 END), 0) as total_stock_value')
            ->selectRaw('COALESCE(SUM(CASE WHEN in_transit_qty > 0 THEN in_transit_qty * avg_unit_cost ELSE 0 END), 0) as total_in_transit_value')
            ->selectRaw('BOOL_OR(min_reorder_level > 0 AND on_hand_qty <= min_reorder_level) as has_low_stock')
            ->selectRaw('
                CASE
                    WHEN COUNT(*) = 1 THEN COALESCE(MAX(avg_unit_cost), 0)
                    WHEN SUM(CASE WHEN on_hand_qty > 0 THEN on_hand_qty ELSE 0 END) > 0
                        THEN SUM(CASE WHEN on_hand_qty > 0 THEN on_hand_qty * avg_unit_cost ELSE 0 END)
                             / SUM(CASE WHEN on_hand_qty > 0 THEN on_hand_qty ELSE 0 END)
                    ELSE COALESCE(MAX(avg_unit_cost), 0)
                END as effective_avg_cost
            ')
            ->selectRaw('CASE WHEN COUNT(*) = 1 THEN MAX(branch_sell_price_override) ELSE NULL END as single_branch_price_override')
            ->selectRaw("MIN(NULLIF(BTRIM(rack_location), '')) as first_rack_location")
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->groupBy('product_id');

        $applyFilters = static function ($q) use ($tenant, $search, $categoryFilter): void {
            $q->where('products.tenant_id', $tenant->id)
                ->when($search !== '', static function ($subQuery) use ($search): void {
                    $like = '%'.addcslashes($search, '%_\\').'%';
                    $subQuery->where(static function ($sub) use ($like): void {
                        $sub->where('products.sku', 'ilike', $like)
                            ->orWhere('products.name', 'ilike', $like)
                            ->orWhere('products.barcode', 'ilike', $like);
                    });
                })
                ->when($categoryFilter !== '', static function ($subQuery) use ($categoryFilter): void {
                    if (strtolower($categoryFilter) === 'uncategorized') {
                        $subQuery->whereNull('products.category_id');
                    } elseif (Uuid::isValid($categoryFilter)) {
                        $subQuery->where('products.category_id', $categoryFilter);
                    } else {
                        $subQuery->whereRaw('1 = 0');
                    }
                });
        };

        $activeBaseQuery = Product::query()
            ->leftJoinSub($stockAgg, 'stock_agg', 'stock_agg.product_id', '=', 'products.id');
        $applyFilters($activeBaseQuery);

        $archivedBaseQuery = Product::onlyTrashed()
            ->leftJoinSub($stockAgg, 'stock_agg', 'stock_agg.product_id', '=', 'products.id');
        $applyFilters($archivedBaseQuery);

        $query = ($statusFilter === 'ARCHIVED' ? clone $archivedBaseQuery : clone $activeBaseQuery)
            ->with([
                'category:id,name,slug,icon_key',
                'uoms',
                'branchStocks' => static function ($q) use ($branch): void {
                    if ($branch instanceof Branch) {
                        $q->where('branch_id', $branch->id);
                    }
                    $q->with('branch:id,code,name');
                },
            ]);

        match ($statusFilter) {
            'LOW_STOCK' => $query
                ->where('products.is_stock_tracked', true)
                ->whereRaw('COALESCE(stock_agg.has_low_stock, false) = true'),
            'OUT_OF_STOCK' => $query
                ->where('products.is_stock_tracked', true)
                ->whereRaw('COALESCE(stock_agg.total_on_hand, 0) <= 0'),
            'IN_TRANSIT' => $query
                ->whereRaw('COALESCE(stock_agg.total_in_transit, 0) > 0'),
            'NON_STOCK' => $query
                ->where('products.is_stock_tracked', false),
            default => null,
        };

        match ($sortKey) {
            'sku' => $query->orderBy('products.sku', $sortDir),
            'name' => $query->orderBy('products.name', $sortDir),
            'base_uom' => $query->orderBy('products.base_uom', $sortDir),
            'on_hand' => $query->orderByRaw("COALESCE(stock_agg.total_on_hand, 0) {$sortDir}"),
            'avg_cost' => $query->orderByRaw("COALESCE(stock_agg.effective_avg_cost, 0) {$sortDir}"),
            'sell_price' => $query->orderByRaw("COALESCE(stock_agg.single_branch_price_override, products.default_sell_price) {$sortDir}"),
            'rack' => $query->orderByRaw("stock_agg.first_rack_location {$sortDir} NULLS LAST"),
            'status' => $query->orderByRaw("
                CASE
                    WHEN products.is_stock_tracked = false THEN 4
                    WHEN COALESCE(stock_agg.total_on_hand, 0) <= 0 THEN 1
                    WHEN COALESCE(stock_agg.has_low_stock, false) = true THEN 2
                    ELSE 3
                END {$sortDir}
            "),
            default => $query->orderBy('products.sku', 'asc'),
        };

        if ($sortKey !== '' && $sortKey !== 'sku') {
            $query->orderBy('products.sku', 'asc');
        }

        return [
            'query' => $query,
            'active_base' => $activeBaseQuery,
            'archived_base' => $archivedBaseQuery,
            'stock_agg' => $stockAgg,
        ];
    }

    public function show(Request $request, string $productId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        if (! Uuid::isValid($productId)) {
            return response()->json(['error' => 'PRODUCT_NOT_FOUND', 'message' => 'Product not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['inventory.view', 'inventory.manage_products', 'purchasing.view', 'purchasing.create_po', 'sales.view'],
            requestedBranchId: $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            isMutation: false,
            requireBranch: false,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'product', $productId);
        }

        $branch = $auth['branch'];

        $product = Product::withTrashed()
            ->where('tenant_id', $tenant->id)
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
            ->find($productId);

        if (! $product instanceof Product) {
            return response()->json(['error' => 'PRODUCT_NOT_FOUND', 'message' => 'Product not found.'], Response::HTTP_NOT_FOUND);
        }

        return response()->json([
            'branch_id' => $branch?->id,
            'data' => $this->serializeProduct($product, $branch),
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

    public function destroy(Request $request, string $productId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        if (! Uuid::isValid($productId)) {
            return response()->json(['error' => 'PRODUCT_NOT_FOUND', 'message' => 'Product not found.'], Response::HTTP_NOT_FOUND);
        }

        $requestedBranchId = $request->query('branch_id') ?? $request->input('branch_id');
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['inventory.manage_products'],
            requestedBranchId: $requestedBranchId ? (string) $requestedBranchId : null,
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

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $this->upsertProduct->archive($tenant, $branch, $actor, $product, $request->ip());

        return response()->json(['status' => 'archived', 'product_id' => $productId]);
    }

    public function restore(Request $request, string $productId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        if (! Uuid::isValid($productId)) {
            return response()->json(['error' => 'PRODUCT_NOT_FOUND', 'message' => 'Product not found.'], Response::HTTP_NOT_FOUND);
        }

        $requestedBranchId = $request->query('branch_id') ?? $request->input('branch_id');
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['inventory.manage_products'],
            requestedBranchId: $requestedBranchId ? (string) $requestedBranchId : null,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'product', $productId);
        }

        $product = Product::onlyTrashed()->where('tenant_id', $tenant->id)->find($productId);
        if (! $product instanceof Product) {
            return response()->json(['error' => 'PRODUCT_NOT_FOUND', 'message' => 'Archived product not found.'], Response::HTTP_NOT_FOUND);
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $result = $this->upsertProduct->restore($tenant, $branch, $actor, $product, $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'product', $product->id);
        }

        return response()->json([
            'status' => 'restored',
            'data' => $this->serializeProduct($result['product'], $branch),
        ]);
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
            'track_batches' => (bool) ($p->track_batches || $p->track_batch_expiry),
            'track_batch_expiry' => (bool) ($p->track_batch_expiry || $p->track_batches),
            'use_bins' => (bool) ($p->use_bins ?? false),
            'valuation_method' => $p->valuation_method,
            'standard_cost' => (float) ($p->standard_cost ?? 0.0),
            'unit_weight_kg' => (float) ($p->unit_weight_kg ?? 0.0),
            'is_sample_data' => $p->is_sample_data,
            'deleted_at' => $p->deleted_at?->toIso8601String(),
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
