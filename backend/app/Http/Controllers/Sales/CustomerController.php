<?php

declare(strict_types=1);

namespace App\Http\Controllers\Sales;

use App\Actions\Sales\UpsertCustomerAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Sales\StoreCustomerRequest;
use App\Http\Requests\Sales\UpdateCustomerRequest;
use App\Models\Branch;
use App\Models\Customer;
use App\Services\Rbac\OperationalAccessGuard;
use App\Services\Sales\SalesDocumentSupportService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class CustomerController extends Controller
{
    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly UpsertCustomerAction $upsertCustomer,
        private readonly SalesDocumentSupportService $support,
    ) {}

    public function index(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['sales.view', 'sales.create_order', 'sales.create_invoice', 'sales.verify_ar'],
            requestedBranchId: null,
            isMutation: false,
            requireBranch: false,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'customer');
        }

        $q = trim((string) $request->query('q', ''));
        $customers = Customer::query()
            ->where('tenant_id', $tenant->id)
            ->when($q !== '', static function ($query) use ($q): void {
                $like = '%'.$q.'%';
                $query->where(static function ($sub) use ($like): void {
                    $sub->where('name', 'ilike', $like)
                        ->orWhere('code', 'ilike', $like);
                });
            })
            ->orderBy('name')
            ->limit(200)
            ->get();

        return response()->json([
            'data' => $customers->map(function (Customer $c) use ($tenant): array {
                $openAr = $this->support->openArExposure($tenant->id, $c->id);
                $limit = (float) $c->credit_limit;

                return [
                    'id' => $c->id,
                    'code' => $c->code,
                    'name' => $c->name,
                    'contact_email' => $c->contact_email,
                    'phone_number' => $c->phone_number,
                    'tax_id_npwp' => $c->tax_id_npwp,
                    'payment_terms_days' => (int) $c->payment_terms_days,
                    'credit_limit' => $limit,
                    'open_ar_balance' => $openAr,
                    'available_credit' => max(0.0, round($limit - $openAr, 4)),
                    'address' => $c->address,
                    'pending_credit_limit' => $c->pending_credit_limit !== null ? (float) $c->pending_credit_limit : null,
                    'credit_limit_change_status' => $c->credit_limit_change_status,
                    'is_sample_data' => (bool) $c->is_sample_data,
                ];
            })->values()->all(),
        ]);
    }

    public function store(StoreCustomerRequest $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $data = $request->validated();

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['sales.create_order'],
            requestedBranchId: isset($data['branch_id']) ? (string) $data['branch_id'] : null,
            isMutation: true,
            requireBranch: false,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'customer');
        }

        $result = $this->upsertCustomer->create($tenant, $actor, $data, $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'customer');
        }

        $c = $result['customer'];

        return response()->json([
            'data' => [
                'id' => $c->id,
                'code' => $c->code,
                'name' => $c->name,
                'contact_email' => $c->contact_email,
                'phone_number' => $c->phone_number,
                'tax_id_npwp' => $c->tax_id_npwp,
                'payment_terms_days' => (int) $c->payment_terms_days,
                'credit_limit' => (float) $c->credit_limit,
                'open_ar_balance' => 0.0,
                'available_credit' => (float) $c->credit_limit,
                'address' => $c->address,
                'pending_credit_limit' => null,
                'credit_limit_change_status' => $c->credit_limit_change_status,
                'is_sample_data' => false,
            ],
        ], Response::HTTP_CREATED);
    }

    public function update(UpdateCustomerRequest $request, string $customerId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $customer = Customer::query()->where('tenant_id', $tenant->id)->find($customerId);
        if (! $customer instanceof Customer) {
            return response()->json(['error' => 'CUSTOMER_NOT_FOUND', 'message' => 'Customer not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['sales.create_order'],
            requestedBranchId: null,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'customer', $customer->id);
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $result = $this->upsertCustomer->update($tenant, $branch, $actor, $customer, $request->validated(), $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'customer', $customer->id);
        }

        $c = $result['customer'];
        $openAr = $this->support->openArExposure($tenant->id, $c->id);

        return response()->json([
            'data' => [
                'id' => $c->id,
                'code' => $c->code,
                'name' => $c->name,
                'contact_email' => $c->contact_email,
                'phone_number' => $c->phone_number,
                'tax_id_npwp' => $c->tax_id_npwp,
                'payment_terms_days' => (int) $c->payment_terms_days,
                'credit_limit' => (float) $c->credit_limit,
                'open_ar_balance' => $openAr,
                'available_credit' => max(0.0, round((float) $c->credit_limit - $openAr, 4)),
                'address' => $c->address,
                'pending_credit_limit' => $c->pending_credit_limit !== null ? (float) $c->pending_credit_limit : null,
                'credit_limit_change_status' => $c->credit_limit_change_status,
                'is_sample_data' => (bool) $c->is_sample_data,
            ],
            'credit_limit_approval_submitted' => $result['credit_limit_approval_submitted'],
            'approval_item_id' => $result['approval_item_id'],
        ]);
    }
}
