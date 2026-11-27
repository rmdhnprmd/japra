<?php

declare(strict_types=1);

namespace App\Http\Controllers\Inventory;

use App\Actions\Inventory\ManageProductCategoryAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Inventory\StoreProductCategoryRequest;
use App\Http\Requests\Inventory\UpdateProductCategoryRequest;
use App\Models\ProductCategory;
use App\Services\Rbac\OperationalAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

final class ProductCategoryController extends Controller
{
    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly ManageProductCategoryAction $manageCategory,
    ) {}

    public function index(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['inventory.view', 'inventory.manage_products', 'purchasing.view', 'sales.view'],
            requestedBranchId: null,
            isMutation: false,
            requireBranch: false,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'product_category');
        }

        $categories = ProductCategory::query()
            ->withCount('products')
            ->where('tenant_id', $tenant->id)
            ->orderBy('sort_order')
            ->orderBy('name')
            ->get();

        return response()->json([
            'data' => $categories->map(fn (ProductCategory $c): array => $this->serializeCategory($c))->values()->all(),
        ]);
    }

    public function store(StoreProductCategoryRequest $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['inventory.manage_products'],
            requestedBranchId: null,
            isMutation: true,
            requireBranch: false,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'product_category');
        }

        $result = $this->manageCategory->create(
            tenant: $tenant,
            branch: $auth['branch'],
            actor: $actor,
            data: $request->validated(),
            ipAddress: $request->ip(),
        );

        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'product_category');
        }

        return response()->json([
            'data' => $this->serializeCategory($result['category']),
        ], Response::HTTP_CREATED);
    }

    public function update(UpdateProductCategoryRequest $request, string $categoryId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        if (! Uuid::isValid($categoryId)) {
            return response()->json(['error' => 'CATEGORY_NOT_FOUND', 'message' => 'Product category not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['inventory.manage_products'],
            requestedBranchId: null,
            isMutation: true,
            requireBranch: false,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'product_category', $categoryId);
        }

        $category = ProductCategory::query()->where('tenant_id', $tenant->id)->find($categoryId);
        if (! $category instanceof ProductCategory) {
            return response()->json(['error' => 'CATEGORY_NOT_FOUND', 'message' => 'Product category not found.'], Response::HTTP_NOT_FOUND);
        }

        $result = $this->manageCategory->update(
            tenant: $tenant,
            branch: $auth['branch'],
            actor: $actor,
            category: $category,
            data: $request->validated(),
            ipAddress: $request->ip(),
        );

        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'product_category', $categoryId);
        }

        $fresh = $result['category']->loadCount('products');

        return response()->json(['data' => $this->serializeCategory($fresh)]);
    }

    public function destroy(Request $request, string $categoryId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        if (! Uuid::isValid($categoryId)) {
            return response()->json(['error' => 'CATEGORY_NOT_FOUND', 'message' => 'Product category not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['inventory.manage_products'],
            requestedBranchId: null,
            isMutation: true,
            requireBranch: false,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'product_category', $categoryId);
        }

        $category = ProductCategory::query()->where('tenant_id', $tenant->id)->find($categoryId);
        if (! $category instanceof ProductCategory) {
            return response()->json(['error' => 'CATEGORY_NOT_FOUND', 'message' => 'Product category not found.'], Response::HTTP_NOT_FOUND);
        }

        $this->manageCategory->delete(
            tenant: $tenant,
            branch: $auth['branch'],
            actor: $actor,
            category: $category,
            ipAddress: $request->ip(),
        );

        return response()->json([
            'status' => 'deleted',
            'category_id' => $categoryId,
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function serializeCategory(ProductCategory $c): array
    {
        return [
            'id' => $c->id,
            'name' => $c->name,
            'slug' => $c->slug,
            'icon_key' => $c->icon_key,
            'sort_order' => (int) $c->sort_order,
            'products_count' => (int) ($c->products_count ?? 0),
            'is_sample_data' => (bool) $c->is_sample_data,
        ];
    }
}
