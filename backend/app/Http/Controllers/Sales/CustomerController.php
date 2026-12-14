<?php

declare(strict_types=1);

namespace App\Http\Controllers\Sales;

use App\Actions\Sales\UpsertCustomerAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Sales\StoreCustomerRequest;
use App\Http\Requests\Sales\UpdateCustomerRequest;
use App\Http\Resources\Sales\CustomerResource;
use App\Models\Branch;
use App\Models\Customer;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Rbac\OperationalAccessGuard;
use App\Services\Sales\SalesExportCsvGenerator;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Symfony\Component\HttpFoundation\Response;

final class CustomerController extends Controller
{
    private const VIEW_PERMISSIONS = ['sales.view', 'sales.create_order', 'sales.create_invoice', 'sales.verify_ar'];

    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly UpsertCustomerAction $upsertCustomer,
        private readonly CustomerResource $resource,
        private readonly SalesExportCsvGenerator $csvGenerator,
    ) {}

    public function index(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize($tenant, $actor, self::VIEW_PERMISSIONS, null, false, false);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'customer');
        }

        return response()->json($this->resource->indexPayload($request, $tenant));
    }

    public function exportCsv(Request $request): HttpResponse|JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize($tenant, $actor, self::VIEW_PERMISSIONS, null, false, false);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'customer');
        }

        $status = strtolower(trim((string) $request->query('status', 'active')));

        return $this->csvGenerator->customersResponse($this->resource->exportRows($request, $tenant), null, $status === 'deleted' ? 'deleted' : 'active');
    }

    public function locationNames(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize($tenant, $actor, self::VIEW_PERMISSIONS, null, false, false);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'customer');
        }

        return response()->json($this->resource->locationNamesPayload($tenant));
    }

    public function show(Request $request, string $customerId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize($tenant, $actor, self::VIEW_PERMISSIONS, $this->resolveRequestedBranchId($request), false, false);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'customer', $customerId);
        }

        $customer = Customer::withTrashed()->where('tenant_id', $tenant->id)->find($customerId);
        if (! $customer instanceof Customer) {
            return response()->json(['error' => 'CUSTOMER_NOT_FOUND', 'message' => 'Customer not found.'], Response::HTTP_NOT_FOUND);
        }

        return response()->json($this->resource->detailPayload($customer, $tenant, $auth['branch'] instanceof Branch ? $auth['branch'] : null));
    }

    public function store(StoreCustomerRequest $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $data = $request->validated();
        $auth = $this->accessGuard->authorize($tenant, $actor, ['sales.create_order'], isset($data['branch_id']) ? (string) $data['branch_id'] : null, true, false);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'customer');
        }

        $result = $this->upsertCustomer->create($tenant, $actor, $data, $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'customer');
        }

        return response()->json(['data' => $this->resource->serializeCustomer($result['customer'], $tenant->id, 0.0)], Response::HTTP_CREATED);
    }

    public function update(UpdateCustomerRequest $request, string $customerId): JsonResponse
    {
        return $this->runCustomerMutation($request, $customerId, false, fn (Tenant $t, Branch $b, User $u, Customer $c): array => $this->upsertCustomer->update($t, $b, $u, $c, $request->validated(), $request->ip()), fn (array $r, Tenant $t): array => ['data' => $this->resource->serializeCustomer($r['customer'], $t->id), 'credit_limit_approval_submitted' => $r['credit_limit_approval_submitted'], 'approval_item_id' => $r['approval_item_id']]);
    }

    public function destroy(Request $request, string $customerId): JsonResponse
    {
        return $this->runCustomerMutation($request, $customerId, false, fn (Tenant $t, Branch $b, User $u, Customer $c): array => $this->upsertCustomer->delete($t, $b, $u, $c, $request->ip()), static fn (): array => ['status' => 'deleted', 'customer_id' => $customerId]);
    }

    public function restore(Request $request, string $customerId): JsonResponse
    {
        return $this->runCustomerMutation($request, $customerId, true, fn (Tenant $t, Branch $b, User $u, Customer $c): array => $this->upsertCustomer->restore($t, $b, $u, $c, $request->ip()), fn (array $r, Tenant $t): array => ['status' => 'restored', 'data' => $this->resource->serializeCustomer($r['customer'], $t->id)]);
    }

    /**
     * @param  callable(Tenant, Branch, User, Customer): array<string, mixed>  $action
     * @param  callable(array<string, mixed>, Tenant): array<string, mixed>  $formatter
     */
    private function runCustomerMutation(Request $request, string $customerId, bool $onlyTrashed, callable $action, callable $formatter): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize($tenant, $actor, ['sales.create_order'], $this->resolveRequestedBranchId($request), true, true);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'customer', $customerId);
        }

        $customer = ($onlyTrashed ? Customer::onlyTrashed() : Customer::query())->where('tenant_id', $tenant->id)->find($customerId);
        if (! $customer instanceof Customer) {
            return response()->json(['error' => 'CUSTOMER_NOT_FOUND', 'message' => $onlyTrashed ? 'Deleted customer not found.' : 'Customer not found.'], Response::HTTP_NOT_FOUND);
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $result = $action($tenant, $branch, $actor, $customer);

        return $result['ok'] ? response()->json($formatter($result, $tenant)) : $this->respondFailure($result, $request, $actor, 'customer', $customer->id);
    }

    private function resolveRequestedBranchId(Request $request): ?string
    {
        $branchId = $request->query('branch_id') ?? $request->input('branch_id');

        return $branchId ? (string) $branchId : null;
    }
}
