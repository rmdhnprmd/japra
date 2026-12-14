<?php

declare(strict_types=1);

namespace App\Http\Controllers\Purchasing;

use App\Actions\Purchasing\UpsertSupplierAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Purchasing\StoreSupplierRequest;
use App\Http\Requests\Purchasing\UpdateSupplierRequest;
use App\Http\Resources\Purchasing\SupplierResource;
use App\Models\Branch;
use App\Models\Supplier;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Purchasing\PurchasingExportCsvGenerator;
use App\Services\Rbac\OperationalAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Symfony\Component\HttpFoundation\Response;

final class SupplierController extends Controller
{
    private const VIEW_PERMISSIONS = ['purchasing.view', 'purchasing.create_po', 'purchasing.verify_3way', 'purchasing.pay_bill'];

    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly UpsertSupplierAction $upsertSupplier,
        private readonly SupplierResource $resource,
        private readonly PurchasingExportCsvGenerator $csvGenerator,
    ) {}

    public function index(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize($tenant, $actor, self::VIEW_PERMISSIONS, $this->requestedBranchId($request), false, false);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'supplier');
        }

        return response()->json($this->resource->indexPayload($request, $tenant, $auth['branch'] instanceof Branch ? $auth['branch'] : null));
    }

    public function exportCsv(Request $request): HttpResponse|JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize($tenant, $actor, self::VIEW_PERMISSIONS, $this->requestedBranchId($request), false, false);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'supplier');
        }

        $status = strtolower(trim((string) $request->query('status', 'active')));

        return $this->csvGenerator->suppliersResponse($this->resource->exportRows($request, $tenant), null, $status === 'deleted' ? 'deleted' : 'active');
    }

    public function show(Request $request, string $supplierId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize($tenant, $actor, self::VIEW_PERMISSIONS, $this->requestedBranchId($request), false, false);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'supplier', $supplierId);
        }

        $supplier = Supplier::withTrashed()->where('tenant_id', $tenant->id)->find($supplierId);
        if (! $supplier instanceof Supplier) {
            return response()->json(['error' => 'SUPPLIER_NOT_FOUND', 'message' => 'Supplier not found.'], Response::HTTP_NOT_FOUND);
        }

        return response()->json($this->resource->detailPayload($supplier, $tenant, $auth['branch'] instanceof Branch ? $auth['branch'] : null));
    }

    public function store(StoreSupplierRequest $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $data = $request->validated();
        $auth = $this->accessGuard->authorize($tenant, $actor, ['purchasing.create_po'], isset($data['branch_id']) ? (string) $data['branch_id'] : null, true, true);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'supplier');
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $result = $this->upsertSupplier->create($tenant, $branch, $actor, $data, $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'supplier');
        }

        return response()->json(['data' => $this->resource->formatSupplier($result['supplier'])], Response::HTTP_CREATED);
    }

    public function update(UpdateSupplierRequest $request, string $supplierId): JsonResponse
    {
        $data = $request->validated();
        $branchId = isset($data['branch_id']) ? (string) $data['branch_id'] : null;

        return $this->runSupplierMutation($request, $supplierId, $branchId, false, fn (Tenant $t, Branch $b, User $u, Supplier $s): array => $this->upsertSupplier->update($t, $b, $u, $s, $data, $request->ip()), fn (array $r): array => ['data' => $this->resource->formatSupplier($r['supplier']), 'bank_change_submitted' => $r['bank_change_submitted']]);
    }

    public function destroy(Request $request, string $supplierId): JsonResponse
    {
        return $this->runSupplierMutation($request, $supplierId, $this->requestedBranchId($request), false, fn (Tenant $t, Branch $b, User $u, Supplier $s): array => $this->upsertSupplier->delete($t, $b, $u, $s, $request->ip()), static fn (): array => ['status' => 'deleted', 'supplier_id' => $supplierId]);
    }

    public function restore(Request $request, string $supplierId): JsonResponse
    {
        return $this->runSupplierMutation($request, $supplierId, $this->requestedBranchId($request), true, fn (Tenant $t, Branch $b, User $u, Supplier $s): array => $this->upsertSupplier->restore($t, $b, $u, $s, $request->ip()), fn (array $r): array => ['status' => 'restored', 'data' => $this->resource->formatSupplier($r['supplier'])]);
    }

    /**
     * @param  callable(Tenant, Branch, User, Supplier): array<string, mixed>  $action
     * @param  callable(array<string, mixed>): array<string, mixed>  $formatter
     */
    private function runSupplierMutation(Request $request, string $supplierId, ?string $requestedBranchId, bool $onlyTrashed, callable $action, callable $formatter): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize($tenant, $actor, ['purchasing.create_po'], $requestedBranchId, true, true);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'supplier', $supplierId);
        }

        $supplier = ($onlyTrashed ? Supplier::onlyTrashed() : Supplier::query())->where('tenant_id', $tenant->id)->find($supplierId);
        if (! $supplier instanceof Supplier) {
            return response()->json(['error' => 'SUPPLIER_NOT_FOUND', 'message' => $onlyTrashed ? 'Deleted supplier not found.' : 'Supplier not found.'], Response::HTTP_NOT_FOUND);
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $result = $action($tenant, $branch, $actor, $supplier);

        return $result['ok'] ? response()->json($formatter($result)) : $this->respondFailure($result, $request, $actor, 'supplier', $supplier->id);
    }

    private function requestedBranchId(Request $request): ?string
    {
        $branchId = $request->query('branch_id') ?? $request->input('branch_id');

        return $branchId ? (string) $branchId : null;
    }
}
