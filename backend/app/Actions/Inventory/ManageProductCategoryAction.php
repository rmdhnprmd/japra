<?php

declare(strict_types=1);

namespace App\Actions\Inventory;

use App\Models\Branch;
use App\Models\ProductCategory;
use App\Models\Tenant;
use App\Models\User;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Creates, updates, or deletes tenant-wide product categories with unique slug enforcement.
 */
final class ManageProductCategoryAction
{
    public function __construct(
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, category: ProductCategory}|array{ok: false, status: int, error: string, message: string}
     */
    public function create(
        Tenant $tenant,
        ?Branch $branch,
        User $actor,
        array $data,
        ?string $ipAddress = null,
    ): array {
        $name = trim((string) ($data['name'] ?? ''));
        if ($name === '') {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'INVALID_CATEGORY_NAME',
                'message' => 'Category name cannot be empty.',
            ];
        }

        $rawSlug = trim((string) ($data['slug'] ?? ''));
        $slug = $this->resolveSlug($rawSlug !== '' ? $rawSlug : $name);

        if (ProductCategory::query()->where('tenant_id', $tenant->id)->where('slug', $slug)->exists()) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'DUPLICATE_CATEGORY',
                'message' => "Category '{$slug}' already exists in this workspace.",
            ];
        }

        $category = DB::transaction(function () use ($tenant, $branch, $actor, $data, $name, $slug, $ipAddress): ProductCategory {
            $created = ProductCategory::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'name' => $name,
                'slug' => $slug,
                'icon_key' => (string) ($data['icon_key'] ?? 'general'),
                'sort_order' => (int) ($data['sort_order'] ?? 0),
                'is_sample_data' => false,
            ]);

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branch?->id,
                actorId: $actor->id,
                eventType: 'PRODUCT_CATEGORY_CREATED',
                targetType: 'product_category',
                targetId: $created->id,
                auditMetadata: ['name' => $created->name, 'slug' => $created->slug, 'icon_key' => $created->icon_key],
                ipAddress: $ipAddress,
            );

            return $created;
        });

        return ['ok' => true, 'category' => $category];
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, category: ProductCategory}|array{ok: false, status: int, error: string, message: string}
     */
    public function update(
        Tenant $tenant,
        ?Branch $branch,
        User $actor,
        ProductCategory $category,
        array $data,
        ?string $ipAddress = null,
    ): array {
        $name = array_key_exists('name', $data) ? trim((string) $data['name']) : $category->name;
        if ($name === '') {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'INVALID_CATEGORY_NAME',
                'message' => 'Category name cannot be empty.',
            ];
        }

        $rawSlug = array_key_exists('slug', $data) ? trim((string) ($data['slug'] ?? '')) : '';
        if ($rawSlug !== '') {
            $slug = $this->resolveSlug($rawSlug);
        } elseif (array_key_exists('name', $data)) {
            $slug = $this->resolveSlug($name);
        } else {
            $slug = $category->slug;
        }

        if (
            $slug !== $category->slug
            && ProductCategory::query()
                ->where('tenant_id', $tenant->id)
                ->where('slug', $slug)
                ->where('id', '!=', $category->id)
                ->exists()
        ) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'DUPLICATE_CATEGORY',
                'message' => "Category '{$slug}' already exists in this workspace.",
            ];
        }

        $updated = DB::transaction(function () use ($tenant, $branch, $actor, $category, $data, $name, $slug, $ipAddress): ProductCategory {
            $category->forceFill([
                'name' => $name,
                'slug' => $slug,
                'icon_key' => array_key_exists('icon_key', $data) ? (string) $data['icon_key'] : $category->icon_key,
                'sort_order' => array_key_exists('sort_order', $data) ? (int) $data['sort_order'] : (int) $category->sort_order,
            ])->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branch?->id,
                actorId: $actor->id,
                eventType: 'PRODUCT_CATEGORY_UPDATED',
                targetType: 'product_category',
                targetId: $category->id,
                auditMetadata: ['name' => $category->name, 'slug' => $category->slug, 'icon_key' => $category->icon_key],
                ipAddress: $ipAddress,
            );

            return $category->fresh();
        });

        return ['ok' => true, 'category' => $updated];
    }

    public function delete(
        Tenant $tenant,
        ?Branch $branch,
        User $actor,
        ProductCategory $category,
        ?string $ipAddress = null,
    ): void {
        DB::transaction(function () use ($tenant, $branch, $actor, $category, $ipAddress): void {
            $categoryId = $category->id;
            $meta = ['name' => $category->name, 'slug' => $category->slug];
            $category->delete();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branch?->id,
                actorId: $actor->id,
                eventType: 'PRODUCT_CATEGORY_DELETED',
                targetType: 'product_category',
                targetId: $categoryId,
                auditMetadata: $meta,
                ipAddress: $ipAddress,
            );
        });
    }

    private function resolveSlug(string $source): string
    {
        $slug = Str::slug($source);
        if ($slug !== '') {
            return substr($slug, 0, 100);
        }

        return 'cat-'.substr(hash('sha256', mb_strtolower($source)), 0, 8);
    }
}
