<?php

declare(strict_types=1);

namespace App\Http\Controllers\Purchasing;

use App\Actions\Purchasing\UpsertSupplierAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Purchasing\StoreSupplierRequest;
use App\Http\Requests\Purchasing\UpdateSupplierRequest;
use App\Models\Branch;
use App\Models\Supplier;
use App\Services\Rbac\OperationalAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class SupplierController extends Controller
{
    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly UpsertSupplierAction $upsertSupplier,
    ) {}

    public function index(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['purchasing.view', 'purchasing.create_po', 'purchasing.verify_3way', 'purchasing.pay_bill'],
            requestedBranchId: $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            isMutation: false,
            requireBranch: false,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'supplier');
        }

        $search = trim((string) $request->query('q', ''));
        $suppliers = Supplier::query()
            ->where('tenant_id', $tenant->id)
            ->when($search !== '', static function ($q) use ($search): void {
                $q->where(static function ($sub) use ($search): void {
                    $sub->where('code', 'ilike', "%{$search}%")
                        ->orWhere('name', 'ilike', "%{$search}%");
                });
            })
            ->orderBy('name')
            ->limit(200)
            ->get();

        return response()->json([
            'data' => $suppliers->map(fn (Supplier $s): array => $this->formatSupplier($s))->values()->all(),
        ]);
    }

    /** @return array<string, mixed> */
    private function formatSupplier(Supplier $s): array
    {
        return [
            'id' => $s->id,
            'code' => $s->code,
            'name' => $s->name,
            'contact_email' => $s->contact_email,
            'phone_number' => $s->phone_number,
            'tax_id_npwp' => $s->tax_id_npwp,
            'payment_terms_days' => (int) $s->payment_terms_days,
            'bank_code' => $s->bank_code,
            'bank_account_number' => $s->bank_account_number,
            'bank_account_holder' => $s->bank_account_holder,
            'bank_change_status' => $s->bank_change_status,
            'pending_bank_payload' => $s->pending_bank_payload,
            'is_sample_data' => (bool) $s->is_sample_data,
        ];
    }

    public function store(StoreSupplierRequest $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $data = $request->validated();

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['purchasing.create_po'],
            requestedBranchId: isset($data['branch_id']) ? (string) $data['branch_id'] : null,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'supplier');
        }

        $code = strtoupper(trim((string) $data['code']));
        if (Supplier::query()->where('tenant_id', $tenant->id)->where('code', $code)->exists()) {
            return response()->json(['error' => 'DUPLICATE_SUPPLIER_CODE', 'message' => "Supplier code {$code} already exists."], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $supplier = $this->upsertSupplier->create($tenant, $branch, $actor, $data, $request->ip());

        return response()->json(['data' => $this->formatSupplier($supplier)], Response::HTTP_CREATED);
    }

    public function update(UpdateSupplierRequest $request, string $supplierId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $data = $request->validated();

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['purchasing.create_po'],
            requestedBranchId: isset($data['branch_id']) ? (string) $data['branch_id'] : null,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'supplier', $supplierId);
        }

        $supplier = Supplier::query()->where('tenant_id', $tenant->id)->find($supplierId);
        if (! $supplier instanceof Supplier) {
            return response()->json(['error' => 'SUPPLIER_NOT_FOUND', 'message' => 'Supplier not found.'], Response::HTTP_NOT_FOUND);
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $result = $this->upsertSupplier->update($tenant, $branch, $actor, $supplier, $data, $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'supplier', $supplier->id);
        }

        return response()->json([
            'data' => $this->formatSupplier($result['supplier']),
            'bank_change_submitted' => $result['bank_change_submitted'],
        ]);
    }

    public function destroy(Request $request, string $supplierId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $requestedBranchId = $request->query('branch_id')
            ? (string) $request->query('branch_id')
            : ($request->input('branch_id') ? (string) $request->input('branch_id') : null);

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['purchasing.create_po'],
            requestedBranchId: $requestedBranchId,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'supplier', $supplierId);
        }

        $supplier = Supplier::query()->where('tenant_id', $tenant->id)->find($supplierId);
        if (! $supplier instanceof Supplier) {
            return response()->json(['error' => 'SUPPLIER_NOT_FOUND', 'message' => 'Supplier not found.'], Response::HTTP_NOT_FOUND);
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $this->upsertSupplier->delete($tenant, $branch, $actor, $supplier, $request->ip());

        return response()->json([
            'status' => 'deleted',
            'supplier_id' => $supplierId,
        ]);
    }
}
