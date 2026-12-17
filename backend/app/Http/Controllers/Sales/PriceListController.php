<?php

declare(strict_types=1);

namespace App\Http\Controllers\Sales;

use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\Customer;
use App\Models\CustomerGroup;
use App\Models\PriceList;
use App\Models\PriceListItem;
use App\Models\Product;
use App\Services\Rbac\OperationalAccessGuard;
use App\Services\Sales\PriceResolutionService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

final class PriceListController extends Controller
{
    private const VIEW_PERMISSIONS = ['sales.view', 'sales.create_order', 'sales.create_invoice', 'pos.operate_register'];

    private const MANAGE_PERMISSIONS = ['sales.create_order', 'sales.create_invoice'];

    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly PriceResolutionService $priceResolver,
    ) {}

    public function index(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize($tenant, $actor, self::VIEW_PERMISSIONS, null, false, false);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'price_list');
        }

        $scopeType = strtoupper(trim((string) $request->query('scope_type', '')));
        $currency = strtoupper(trim((string) $request->query('currency_code', '')));
        $q = trim((string) $request->query('q', ''));
        $activeOnly = filter_var($request->query('active_only', false), FILTER_VALIDATE_BOOLEAN);

        $lists = PriceList::query()
            ->with([
                'customer:id,code,name',
                'customerGroup:id,code,name',
                'branch:id,code,name',
                'items.product:id,sku,name,base_uom,default_sell_price',
            ])
            ->withCount('items')
            ->where('tenant_id', $tenant->id)
            ->when($scopeType !== '' && $scopeType !== 'ALL', static fn ($query) => $query->where('scope_type', $scopeType))
            ->when($currency !== '', static fn ($query) => $query->where('currency_code', $currency))
            ->when($activeOnly, static fn ($query) => $query->where('is_active', true))
            ->when($q !== '', static function ($query) use ($q): void {
                $like = '%'.$q.'%';
                $query->where(static fn ($sub) => $sub->where('code', 'ilike', $like)->orWhere('name', 'ilike', $like));
            })
            ->orderBy('priority')
            ->orderBy('name')
            ->get()
            ->map(static fn (PriceList $pl): array => self::serialize($pl, includeItems: true))
            ->values()
            ->all();

        return response()->json(['data' => $lists]);
    }

    public function show(Request $request, string $priceListId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize($tenant, $actor, self::VIEW_PERMISSIONS, null, false, false);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'price_list', $priceListId);
        }

        $priceList = PriceList::query()
            ->with([
                'customer:id,code,name',
                'customerGroup:id,code,name',
                'branch:id,code,name',
                'items.product:id,sku,name,base_uom,default_sell_price',
            ])
            ->where('tenant_id', $tenant->id)
            ->find($priceListId);

        if (! $priceList instanceof PriceList) {
            return response()->json(['error' => 'PRICE_LIST_NOT_FOUND', 'message' => 'Price list not found.'], Response::HTTP_NOT_FOUND);
        }

        return response()->json(['data' => self::serialize($priceList, includeItems: true)]);
    }

    public function store(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize($tenant, $actor, self::MANAGE_PERMISSIONS, null, true, false);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'price_list');
        }

        $data = $request->validate([
            'code' => ['required', 'string', 'max:50'],
            'name' => ['required', 'string', 'max:150'],
            'scope_type' => ['required', 'string', 'in:CUSTOMER_CONTRACT,CUSTOMER_GROUP,BRANCH,GENERAL'],
            'customer_id' => ['required_if:scope_type,CUSTOMER_CONTRACT', 'nullable', 'uuid'],
            'customer_group_id' => ['required_if:scope_type,CUSTOMER_GROUP', 'nullable', 'uuid'],
            'branch_id' => ['required_if:scope_type,BRANCH', 'nullable', 'uuid'],
            'currency_code' => ['nullable', 'string', 'size:3'],
            'valid_from' => ['nullable', 'date'],
            'valid_to' => ['nullable', 'date', 'after_or_equal:valid_from'],
            'priority' => ['nullable', 'integer', 'min:1', 'max:9999'],
            'is_active' => ['nullable', 'boolean'],
            'notes' => ['nullable', 'string', 'max:500'],
            'items' => ['nullable', 'array', 'max:500'],
            'items.*.product_id' => ['required_with:items', 'uuid'],
            'items.*.uom_name' => ['nullable', 'string', 'max:50'],
            'items.*.min_qty' => ['nullable', 'numeric', 'gt:0'],
            'items.*.unit_price' => ['required_with:items', 'numeric', 'min:0'],
            'items.*.discount_percent' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'items.*.valid_from' => ['nullable', 'date'],
            'items.*.valid_to' => ['nullable', 'date'],
        ]);

        $code = strtoupper(trim((string) $data['code']));
        if (PriceList::query()->where('tenant_id', $tenant->id)->where('code', $code)->exists()) {
            return response()->json([
                'error' => 'PRICE_LIST_CODE_EXISTS',
                'message' => "Price list code [{$code}] already exists.",
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $scopeError = $this->validateScopeTargets($tenant->id, $data);
        if ($scopeError !== null) {
            return $scopeError;
        }

        $priceList = DB::transaction(function () use ($tenant, $actor, $data, $code): PriceList {
            $pl = PriceList::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'code' => $code,
                'name' => trim((string) $data['name']),
                'scope_type' => $data['scope_type'],
                'customer_id' => $data['scope_type'] === 'CUSTOMER_CONTRACT' ? ($data['customer_id'] ?? null) : null,
                'customer_group_id' => $data['scope_type'] === 'CUSTOMER_GROUP' ? ($data['customer_group_id'] ?? null) : null,
                'branch_id' => $data['scope_type'] === 'BRANCH' ? ($data['branch_id'] ?? null) : null,
                'currency_code' => strtoupper(trim((string) ($data['currency_code'] ?? 'IDR'))),
                'valid_from' => $data['valid_from'] ?? null,
                'valid_to' => $data['valid_to'] ?? null,
                'priority' => (int) ($data['priority'] ?? 100),
                'is_active' => (bool) ($data['is_active'] ?? true),
                'notes' => $data['notes'] ?? null,
                'created_by' => $actor->id,
            ]);

            $this->syncItems($tenant->id, $pl, is_array($data['items'] ?? null) ? $data['items'] : []);

            return $pl->load([
                'customer:id,code,name',
                'customerGroup:id,code,name',
                'branch:id,code,name',
                'items.product:id,sku,name,base_uom,default_sell_price',
            ]);
        });

        return response()->json(['data' => self::serialize($priceList, includeItems: true)], Response::HTTP_CREATED);
    }

    public function update(Request $request, string $priceListId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize($tenant, $actor, self::MANAGE_PERMISSIONS, null, true, false);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'price_list', $priceListId);
        }

        $priceList = PriceList::query()->where('tenant_id', $tenant->id)->find($priceListId);
        if (! $priceList instanceof PriceList) {
            return response()->json(['error' => 'PRICE_LIST_NOT_FOUND', 'message' => 'Price list not found.'], Response::HTTP_NOT_FOUND);
        }

        $data = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:150'],
            'scope_type' => ['sometimes', 'string', 'in:CUSTOMER_CONTRACT,CUSTOMER_GROUP,BRANCH,GENERAL'],
            'customer_id' => ['nullable', 'uuid'],
            'customer_group_id' => ['nullable', 'uuid'],
            'branch_id' => ['nullable', 'uuid'],
            'currency_code' => ['sometimes', 'string', 'size:3'],
            'valid_from' => ['nullable', 'date'],
            'valid_to' => ['nullable', 'date'],
            'priority' => ['sometimes', 'integer', 'min:1', 'max:9999'],
            'is_active' => ['sometimes', 'boolean'],
            'notes' => ['nullable', 'string', 'max:500'],
            'items' => ['sometimes', 'array', 'max:500'],
            'items.*.product_id' => ['required_with:items', 'uuid'],
            'items.*.uom_name' => ['nullable', 'string', 'max:50'],
            'items.*.min_qty' => ['nullable', 'numeric', 'gt:0'],
            'items.*.unit_price' => ['required_with:items', 'numeric', 'min:0'],
            'items.*.discount_percent' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'items.*.valid_from' => ['nullable', 'date'],
            'items.*.valid_to' => ['nullable', 'date'],
        ]);

        $merged = array_merge([
            'scope_type' => $priceList->scope_type,
            'customer_id' => $priceList->customer_id,
            'customer_group_id' => $priceList->customer_group_id,
            'branch_id' => $priceList->branch_id,
        ], $data);
        $scopeError = $this->validateScopeTargets($tenant->id, $merged);
        if ($scopeError !== null) {
            return $scopeError;
        }

        $updated = DB::transaction(function () use ($tenant, $priceList, $data): PriceList {
            $updates = [];
            foreach (['name', 'scope_type', 'customer_id', 'customer_group_id', 'branch_id', 'valid_from', 'valid_to', 'priority', 'is_active', 'notes'] as $field) {
                if (array_key_exists($field, $data)) {
                    $updates[$field] = $data[$field];
                }
            }
            if (array_key_exists('currency_code', $data)) {
                $updates['currency_code'] = strtoupper(trim((string) $data['currency_code']));
            }

            if ($updates !== []) {
                $priceList->forceFill($updates)->save();
            }

            if (array_key_exists('items', $data) && is_array($data['items'])) {
                PriceListItem::query()
                    ->where('tenant_id', $tenant->id)
                    ->where('price_list_id', $priceList->id)
                    ->delete();
                $this->syncItems($tenant->id, $priceList, $data['items']);
            }

            return $priceList->fresh([
                'customer:id,code,name',
                'customerGroup:id,code,name',
                'branch:id,code,name',
                'items.product:id,sku,name,base_uom,default_sell_price',
            ]);
        });

        return response()->json(['data' => self::serialize($updated, includeItems: true)]);
    }

    public function destroy(Request $request, string $priceListId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize($tenant, $actor, self::MANAGE_PERMISSIONS, null, true, false);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'price_list', $priceListId);
        }

        $priceList = PriceList::query()->where('tenant_id', $tenant->id)->find($priceListId);
        if (! $priceList instanceof PriceList) {
            return response()->json(['error' => 'PRICE_LIST_NOT_FOUND', 'message' => 'Price list not found.'], Response::HTTP_NOT_FOUND);
        }

        $priceList->delete();

        return response()->json(['status' => 'deleted', 'id' => $priceListId]);
    }

    public function resolve(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $requestedBranchId = $request->input('branch_id') ? (string) $request->input('branch_id') : null;
        $auth = $this->accessGuard->authorize($tenant, $actor, self::VIEW_PERMISSIONS, $requestedBranchId, false, false);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'price_list');
        }

        $data = $request->validate([
            'branch_id' => ['nullable', 'uuid'],
            'customer_id' => ['nullable', 'uuid'],
            'currency_code' => ['nullable', 'string', 'size:3'],
            'as_of_date' => ['nullable', 'date'],
            'product_id' => ['required_without:lines', 'nullable', 'uuid'],
            'qty' => ['nullable', 'numeric', 'gt:0'],
            'uom_name' => ['nullable', 'string', 'max:50'],
            'lines' => ['required_without:product_id', 'nullable', 'array', 'min:1', 'max:200'],
            'lines.*.product_id' => ['required_with:lines', 'uuid'],
            'lines.*.qty' => ['required_with:lines', 'numeric', 'gt:0'],
            'lines.*.uom_name' => ['nullable', 'string', 'max:50'],
        ]);

        $rawLines = is_array($data['lines'] ?? null)
            ? $data['lines']
            : [[
                'product_id' => (string) $data['product_id'],
                'qty' => (float) ($data['qty'] ?? 1),
                'uom_name' => $data['uom_name'] ?? null,
            ]];

        $productIds = array_values(array_unique(array_map(
            static fn (array $r): string => (string) $r['product_id'],
            $rawLines,
        )));
        $products = Product::query()
            ->where('tenant_id', $tenant->id)
            ->whereIn('id', $productIds)
            ->get()
            ->keyBy('id');

        if ($products->count() !== count($productIds)) {
            return response()->json([
                'error' => 'PRODUCT_NOT_FOUND',
                'message' => 'One or more products were not found in this tenant.',
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $lines = array_map(static fn (array $r): array => [
            'product' => $products->get((string) $r['product_id']),
            'qty' => (float) $r['qty'],
            'uom_name' => $r['uom_name'] ?? null,
        ], $rawLines);

        $branchId = ($auth['branch'] instanceof Branch ? $auth['branch']->id : null)
            ?? ($data['branch_id'] ?? $actor->branch_id);

        $resolved = $this->priceResolver->resolveBatch(
            tenantId: $tenant->id,
            lines: $lines,
            customerId: $data['customer_id'] ?? null,
            branchId: $branchId,
            currencyCode: strtoupper(trim((string) ($data['currency_code'] ?? 'IDR'))),
            asOfDate: $data['as_of_date'] ?? null,
        );

        return response()->json(['data' => $resolved]);
    }

    /**
     * @param  array<string, mixed>  $data
     */
    private function validateScopeTargets(string $tenantId, array $data): ?JsonResponse
    {
        if (! empty($data['customer_id']) && ! Customer::query()->where('tenant_id', $tenantId)->where('id', $data['customer_id'])->exists()) {
            return response()->json(['error' => 'CUSTOMER_NOT_FOUND', 'message' => 'Customer not found.'], Response::HTTP_UNPROCESSABLE_ENTITY);
        }
        if (! empty($data['customer_group_id']) && ! CustomerGroup::query()->where('tenant_id', $tenantId)->where('id', $data['customer_group_id'])->exists()) {
            return response()->json(['error' => 'CUSTOMER_GROUP_NOT_FOUND', 'message' => 'Customer group not found.'], Response::HTTP_UNPROCESSABLE_ENTITY);
        }
        if (! empty($data['branch_id']) && ! Branch::query()->where('tenant_id', $tenantId)->where('id', $data['branch_id'])->exists()) {
            return response()->json(['error' => 'BRANCH_NOT_FOUND', 'message' => 'Branch not found.'], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        if (is_array($data['items'] ?? null) && $data['items'] !== []) {
            $productIds = array_values(array_unique(array_map(static fn (array $r): string => (string) $r['product_id'], $data['items'])));
            $validCount = Product::query()->where('tenant_id', $tenantId)->whereIn('id', $productIds)->count();
            if ($validCount !== count($productIds)) {
                return response()->json(['error' => 'PRODUCT_NOT_FOUND', 'message' => 'One or more products do not belong to this tenant.'], Response::HTTP_UNPROCESSABLE_ENTITY);
            }
        }

        return null;
    }

    /**
     * @param  list<array<string, mixed>>  $items
     */
    private function syncItems(string $tenantId, PriceList $priceList, array $items): void
    {
        foreach ($items as $row) {
            PriceListItem::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenantId,
                'price_list_id' => $priceList->id,
                'product_id' => (string) $row['product_id'],
                'uom_name' => isset($row['uom_name']) && trim((string) $row['uom_name']) !== '' ? trim((string) $row['uom_name']) : null,
                'min_qty' => number_format((float) ($row['min_qty'] ?? 1), 4, '.', ''),
                'unit_price' => number_format((float) $row['unit_price'], 4, '.', ''),
                'discount_percent' => number_format((float) ($row['discount_percent'] ?? 0), 2, '.', ''),
                'valid_from' => $row['valid_from'] ?? null,
                'valid_to' => $row['valid_to'] ?? null,
            ]);
        }
    }

    /** @return array<string, mixed> */
    private static function serialize(PriceList $pl, bool $includeItems = false): array
    {
        $payload = [
            'id' => $pl->id,
            'code' => $pl->code,
            'name' => $pl->name,
            'scope_type' => $pl->scope_type,
            'customer_id' => $pl->customer_id,
            'customer_name' => $pl->customer?->name,
            'customer_group_id' => $pl->customer_group_id,
            'customer_group_name' => $pl->customerGroup?->name,
            'branch_id' => $pl->branch_id,
            'branch_name' => $pl->branch?->name,
            'currency_code' => $pl->currency_code,
            'valid_from' => $pl->valid_from?->toDateString(),
            'valid_to' => $pl->valid_to?->toDateString(),
            'priority' => (int) $pl->priority,
            'is_active' => (bool) $pl->is_active,
            'notes' => $pl->notes,
            'items_count' => $pl->relationLoaded('items') ? $pl->items->count() : (int) ($pl->items_count ?? 0),
            'created_at' => $pl->created_at?->toIso8601String(),
        ];

        if ($includeItems && $pl->relationLoaded('items')) {
            $payload['items'] = $pl->items->map(static fn (PriceListItem $item): array => [
                'id' => $item->id,
                'product_id' => $item->product_id,
                'sku' => $item->product?->sku,
                'product_name' => $item->product?->name,
                'base_uom' => $item->product?->base_uom,
                'default_sell_price' => $item->product !== null ? (float) $item->product->default_sell_price : null,
                'uom_name' => $item->uom_name,
                'min_qty' => (float) $item->min_qty,
                'unit_price' => (float) $item->unit_price,
                'discount_percent' => (float) $item->discount_percent,
                'valid_from' => $item->valid_from?->toDateString(),
                'valid_to' => $item->valid_to?->toDateString(),
            ])->values()->all();
        }

        return $payload;
    }
}
