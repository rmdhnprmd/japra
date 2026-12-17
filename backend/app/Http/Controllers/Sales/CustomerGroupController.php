<?php

declare(strict_types=1);

namespace App\Http\Controllers\Sales;

use App\Http\Controllers\Controller;
use App\Models\CustomerGroup;
use App\Services\Rbac\OperationalAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

final class CustomerGroupController extends Controller
{
    private const VIEW_PERMISSIONS = ['sales.view', 'sales.create_order', 'sales.create_invoice'];

    private const MANAGE_PERMISSIONS = ['sales.create_order', 'sales.create_invoice'];

    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
    ) {}

    public function index(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize($tenant, $actor, self::VIEW_PERMISSIONS, null, false, false);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'customer_group');
        }

        $activeOnly = filter_var($request->query('active_only', false), FILTER_VALIDATE_BOOLEAN);

        $groups = CustomerGroup::query()
            ->withCount(['customers', 'priceLists'])
            ->where('tenant_id', $tenant->id)
            ->when($activeOnly, static fn ($q) => $q->where('is_active', true))
            ->orderBy('name')
            ->get()
            ->map(static fn (CustomerGroup $g): array => self::serialize($g))
            ->values()
            ->all();

        return response()->json(['data' => $groups]);
    }

    public function store(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize($tenant, $actor, self::MANAGE_PERMISSIONS, null, true, false);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'customer_group');
        }

        $data = $request->validate([
            'code' => ['required', 'string', 'max:50'],
            'name' => ['required', 'string', 'max:120'],
            'description' => ['nullable', 'string', 'max:500'],
            'default_discount_percent' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'is_active' => ['nullable', 'boolean'],
        ]);

        $code = strtoupper(trim((string) $data['code']));
        if (CustomerGroup::query()->where('tenant_id', $tenant->id)->where('code', $code)->exists()) {
            return response()->json([
                'error' => 'CUSTOMER_GROUP_CODE_EXISTS',
                'message' => "Customer group code [{$code}] already exists.",
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $group = CustomerGroup::create([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $tenant->id,
            'code' => $code,
            'name' => trim((string) $data['name']),
            'description' => isset($data['description']) ? trim((string) $data['description']) : null,
            'default_discount_percent' => number_format((float) ($data['default_discount_percent'] ?? 0), 2, '.', ''),
            'is_active' => (bool) ($data['is_active'] ?? true),
        ]);

        return response()->json(['data' => self::serialize($group)], Response::HTTP_CREATED);
    }

    public function update(Request $request, string $groupId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize($tenant, $actor, self::MANAGE_PERMISSIONS, null, true, false);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'customer_group', $groupId);
        }

        $group = CustomerGroup::query()->where('tenant_id', $tenant->id)->find($groupId);
        if (! $group instanceof CustomerGroup) {
            return response()->json(['error' => 'CUSTOMER_GROUP_NOT_FOUND', 'message' => 'Customer group not found.'], Response::HTTP_NOT_FOUND);
        }

        $data = $request->validate([
            'code' => ['sometimes', 'required', 'string', 'max:50'],
            'name' => ['sometimes', 'required', 'string', 'max:120'],
            'description' => ['nullable', 'string', 'max:500'],
            'default_discount_percent' => ['sometimes', 'numeric', 'min:0', 'max:100'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        if (isset($data['code'])) {
            $nextCode = strtoupper(trim((string) $data['code']));
            if (
                $nextCode !== $group->code
                && CustomerGroup::query()->where('tenant_id', $tenant->id)->where('code', $nextCode)->exists()
            ) {
                return response()->json([
                    'error' => 'CUSTOMER_GROUP_CODE_EXISTS',
                    'message' => "Customer group code [{$nextCode}] already exists.",
                ], Response::HTTP_UNPROCESSABLE_ENTITY);
            }
            $data['code'] = $nextCode;
        }

        if (array_key_exists('default_discount_percent', $data)) {
            $data['default_discount_percent'] = number_format((float) $data['default_discount_percent'], 2, '.', '');
        }

        $group->forceFill($data)->save();

        return response()->json(['data' => self::serialize($group->fresh())]);
    }

    public function destroy(Request $request, string $groupId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize($tenant, $actor, self::MANAGE_PERMISSIONS, null, true, false);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'customer_group', $groupId);
        }

        $group = CustomerGroup::query()->where('tenant_id', $tenant->id)->find($groupId);
        if (! $group instanceof CustomerGroup) {
            return response()->json(['error' => 'CUSTOMER_GROUP_NOT_FOUND', 'message' => 'Customer group not found.'], Response::HTTP_NOT_FOUND);
        }

        $group->delete();

        return response()->json(['status' => 'deleted', 'id' => $groupId]);
    }

    /** @return array<string, mixed> */
    private static function serialize(CustomerGroup $g): array
    {
        return [
            'id' => $g->id,
            'code' => $g->code,
            'name' => $g->name,
            'description' => $g->description,
            'default_discount_percent' => (float) $g->default_discount_percent,
            'is_active' => (bool) $g->is_active,
            'customers_count' => (int) ($g->customers_count ?? 0),
            'price_lists_count' => (int) ($g->price_lists_count ?? 0),
            'created_at' => $g->created_at?->toIso8601String(),
        ];
    }
}
