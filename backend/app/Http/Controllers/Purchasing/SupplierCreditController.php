<?php

declare(strict_types=1);

namespace App\Http\Controllers\Purchasing;

use App\Actions\Purchasing\ApplySupplierCreditAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Purchasing\ApplySupplierCreditRequest;
use App\Http\Resources\Purchasing\SupplierBillResource;
use App\Models\Branch;
use App\Models\Supplier;
use App\Models\SupplierBill;
use App\Services\Purchasing\SupplierCreditPoolService;
use App\Services\Rbac\OperationalAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Handles supplier credit ledger queries (1125) and FIFO credit applications onto Supplier Bills.
 */
final class SupplierCreditController extends Controller
{
    private const VIEW_PERMISSIONS = [
        'purchasing.view', 'purchasing.create_po', 'purchasing.verify_3way',
        'purchasing.pay_bill', 'finance.view', 'finance.pay_disbursement',
    ];

    private const APPLY_PERMISSIONS = [
        'purchasing.pay_bill', 'finance.pay_disbursement', 'approvals.approve_level1',
    ];

    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly SupplierCreditPoolService $creditPool,
        private readonly ApplySupplierCreditAction $applyCreditAction,
        private readonly SupplierBillResource $billResource,
    ) {}

    public function creditLedger(Request $request, string $supplierId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $branchId = $request->query('branch_id') ? trim((string) $request->query('branch_id')) : null;
        $auth = $this->accessGuard->authorize($tenant, $actor, self::VIEW_PERMISSIONS, $branchId, false, false);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'supplier', $supplierId);
        }

        $supplier = Supplier::withTrashed()->where('tenant_id', $tenant->id)->find($supplierId);
        if (! $supplier instanceof Supplier) {
            return response()->json(['error' => 'SUPPLIER_NOT_FOUND', 'message' => 'Supplier not found.'], Response::HTTP_NOT_FOUND);
        }

        $branchScope = $auth['branch'] instanceof Branch ? $auth['branch'] : null;

        return response()->json([
            'data' => $this->creditPool->creditSummaryForSupplier($tenant->id, $supplier->id, $branchScope?->id),
        ]);
    }

    public function applyToBill(ApplySupplierCreditRequest $request, string $billId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $bill = SupplierBill::query()->where('tenant_id', $tenant->id)->find($billId);
        if (! $bill instanceof SupplierBill) {
            return response()->json(['error' => 'BILL_NOT_FOUND', 'message' => 'Supplier Bill not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize($tenant, $actor, self::APPLY_PERMISSIONS, $bill->branch_id, true, true);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'supplier_bill', $bill->id);
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $result = $this->applyCreditAction->execute($tenant, $branch, $actor, $bill, $request->validated(), $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'supplier_bill', $bill->id);
        }

        return response()->json([
            'data' => $this->billResource->formatMutationBill($result['bill']),
            'application_number' => $result['application_number'],
            'applied_amount' => $result['applied_amount'],
            'slices' => $result['slices'],
        ]);
    }
}
