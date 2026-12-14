<?php

declare(strict_types=1);

namespace App\Http\Controllers\Sales;

use App\Actions\Sales\ApplyCustomerCreditAction;
use App\Actions\Sales\ManageCustomerRefundAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Sales\ApplyCustomerCreditRequest;
use App\Http\Requests\Sales\RequestCustomerRefundRequest;
use App\Http\Resources\Sales\CustomerRefundResource;
use App\Http\Resources\Sales\SalesInvoiceResource;
use App\Models\Branch;
use App\Models\Customer;
use App\Models\CustomerRefund;
use App\Services\Rbac\OperationalAccessGuard;
use App\Services\Sales\CustomerCreditPoolService;
use App\Services\Sales\SalesInvoiceAccessResolver;
use App\Services\Shared\PaymentProofStorageService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Handles customer overpayment credit ledger queries, FIFO credit applications onto invoices,
 * and customer credit refund disbursement requests.
 */
final class CustomerCreditController extends Controller
{
    private const VIEW_PERMISSIONS = ['sales.view', 'sales.create_order', 'sales.create_invoice', 'sales.verify_ar', 'finance.view'];

    private const REFUND_PERMISSIONS = ['sales.verify_ar', 'finance.pay_disbursement'];

    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly CustomerCreditPoolService $creditPool,
        private readonly ApplyCustomerCreditAction $applyCreditAction,
        private readonly ManageCustomerRefundAction $refundAction,
        private readonly CustomerRefundResource $refundResource,
        private readonly SalesInvoiceAccessResolver $invoiceAccess,
        private readonly SalesInvoiceResource $invoiceResource,
        private readonly PaymentProofStorageService $paymentProofStorage,
    ) {}

    public function creditLedger(Request $request, string $customerId): JsonResponse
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

        $branchScope = $auth['branch'] instanceof Branch ? $auth['branch'] : null;

        return response()->json([
            'data' => $this->creditPool->creditSummaryForCustomer($tenant->id, $customer->id, $branchScope?->id),
        ]);
    }

    public function applyToInvoice(ApplyCustomerCreditRequest $request, string $invoiceId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $resolved = $this->invoiceAccess->findAndAuthorize($request, $tenant, $actor, $invoiceId, 'verify_ar', true, []);
        if (! $resolved['ok']) {
            return $this->respondFailure($resolved, $request, $actor, 'sales_invoice', $resolved['target_id'] ?? null);
        }

        /** @var Branch $branch */
        $branch = $resolved['branch'];
        $invoice = $resolved['invoice'];
        $result = $this->applyCreditAction->execute($tenant, $branch, $actor, $invoice, $request->validated(), $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'sales_invoice', $invoice->id);
        }

        return response()->json([
            'data' => $this->invoiceResource->detailPayload($tenant, $actor, $result['invoice']),
            'application_number' => $result['application_number'],
            'applied_amount' => $result['applied_amount'],
            'slices' => $result['slices'],
        ]);
    }

    public function requestRefund(RequestCustomerRefundRequest $request, string $customerId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $data = $request->validated();
        $requestedBranchId = isset($data['branch_id']) && is_string($data['branch_id']) ? $data['branch_id'] : null;
        $auth = $this->accessGuard->authorize($tenant, $actor, self::REFUND_PERMISSIONS, $requestedBranchId, true, true);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'customer', $customerId);
        }

        $customer = Customer::query()->where('tenant_id', $tenant->id)->find($customerId);
        if (! $customer instanceof Customer) {
            return response()->json(['error' => 'CUSTOMER_NOT_FOUND', 'message' => 'Customer not found.'], Response::HTTP_NOT_FOUND);
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $storedProofKey = null;
        if ($request->hasFile('payment_proof')) {
            $file = $request->file('payment_proof');
            if ($file !== null) {
                $storedProofKey = $this->paymentProofStorage->store($tenant->id, 'sales/customer-refunds', $customer->id, $file);
                if ($storedProofKey !== null) {
                    $data['payment_proof_attachment_key'] = $storedProofKey;
                }
            }
        }

        $result = $this->refundAction->requestRefund($tenant, $branch, $actor, $customer, $data, $request->ip());
        if (! $result['ok']) {
            $this->paymentProofStorage->delete($storedProofKey);
        }

        return $result['ok']
            ? response()->json($this->refundResource->refundRequestedPayload($result['refund'], $result['approval_item']), Response::HTTP_CREATED)
            : $this->respondFailure($result, $request, $actor, 'customer', $customer->id);
    }

    public function cancelRefund(Request $request, string $customerId, string $refundId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize($tenant, $actor, self::REFUND_PERMISSIONS, $this->resolveRequestedBranchId($request), true, true);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'customer_refund', $refundId);
        }

        $refund = CustomerRefund::query()->where('tenant_id', $tenant->id)->where('customer_id', $customerId)->find($refundId);
        if (! $refund instanceof CustomerRefund) {
            return response()->json(['error' => 'REFUND_NOT_FOUND', 'message' => 'Customer refund request not found.'], Response::HTTP_NOT_FOUND);
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $result = $this->refundAction->cancelPendingRefund($tenant, $branch, $actor, $refund, $request->ip());

        return $result['ok']
            ? response()->json(['status' => 'CANCELLED', 'refund_id' => $refund->id])
            : $this->respondFailure($result, $request, $actor, 'customer_refund', $refund->id);
    }

    public function downloadRefundPaymentProof(Request $request, string $customerId, string $refundId): StreamedResponse|JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $refund = CustomerRefund::query()
            ->where('tenant_id', $tenant->id)
            ->where('customer_id', $customerId)
            ->find($refundId);
        if (! $refund instanceof CustomerRefund) {
            return response()->json(['error' => 'REFUND_NOT_FOUND', 'message' => 'Customer refund request not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize($tenant, $actor, self::VIEW_PERMISSIONS, $refund->branch_id, false, false);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'customer_refund', $refund->id);
        }

        return $this->paymentProofStorage->downloadResponse(
            $tenant->id,
            $refund->payment_proof_attachment_key,
            $refund->refund_number.'-proof',
        );
    }

    private function resolveRequestedBranchId(Request $request): ?string
    {
        $branchId = $request->query('branch_id') ?? $request->input('branch_id');

        return is_string($branchId) && trim($branchId) !== '' ? trim($branchId) : null;
    }
}
