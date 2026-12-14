<?php

declare(strict_types=1);

namespace App\Http\Controllers\Sales;

use App\Actions\Sales\CreateCustomerReceiptAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Sales\CreateCustomerReceiptRequest;
use App\Http\Resources\Sales\CustomerReceiptResource;
use App\Models\ArReceipt;
use App\Models\Branch;
use App\Models\Customer;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Pdf\A4PdfHelper;
use App\Services\Rbac\OperationalAccessGuard;
use App\Services\Sales\CustomerReceiptContextService;
use App\Services\Sales\CustomerReceiptPdfGenerator;
use App\Services\Sales\SalesExportCsvGenerator;
use App\Services\Shared\PaymentProofStorageService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Handles standalone Customer Receipts (multi-invoice AR settlements & Customer Deposits / DP).
 */
final class CustomerReceiptController extends Controller
{
    private const VIEW_PERMISSIONS = ['sales.view', 'sales.create_order', 'sales.create_invoice', 'sales.verify_ar', 'finance.view'];

    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly CustomerReceiptResource $resource,
        private readonly CreateCustomerReceiptAction $createReceiptAction,
        private readonly CustomerReceiptContextService $contextService,
        private readonly CustomerReceiptPdfGenerator $pdfGenerator,
        private readonly SalesExportCsvGenerator $csvGenerator,
        private readonly PaymentProofStorageService $paymentProofStorage,
    ) {}

    public function index(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize($tenant, $actor, self::VIEW_PERMISSIONS, $this->resolveRequestedBranchId($request), false, false);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'ar_receipt');
        }

        return $this->resource->indexResponse($request, $tenant, $auth['branch'] instanceof Branch ? $auth['branch'] : null);
    }

    public function exportCsv(Request $request): HttpResponse|JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize($tenant, $actor, self::VIEW_PERMISSIONS, $this->resolveRequestedBranchId($request), false, false);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'ar_receipt');
        }
        $branch = $auth['branch'] instanceof Branch ? $auth['branch'] : null;

        return $this->csvGenerator->receiptsResponse($this->resource->exportRows($request, $tenant, $branch), $branch);
    }

    public function customerContext(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $customerId = $request->query('customer_id') ? trim((string) $request->query('customer_id')) : '';
        if ($customerId === '') {
            return response()->json(['error' => 'CUSTOMER_ID_REQUIRED', 'message' => 'customer_id query parameter is required.'], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $auth = $this->accessGuard->authorize($tenant, $actor, self::VIEW_PERMISSIONS, $this->resolveRequestedBranchId($request), true, false);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'customer', $customerId);
        }

        $customer = Customer::query()->where('tenant_id', $tenant->id)->find($customerId);
        if (! $customer instanceof Customer) {
            return response()->json(['error' => 'CUSTOMER_NOT_FOUND', 'message' => 'Customer not found.'], Response::HTTP_NOT_FOUND);
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];

        return response()->json(['data' => $this->contextService->buildContext($tenant, $branch, $customer)]);
    }

    public function show(Request $request, string $receiptId): JsonResponse
    {
        $resolved = $this->findAndAuthorizeReceipt($request, $receiptId);

        return $resolved instanceof JsonResponse ? $resolved : response()->json(['data' => $this->resource->detailPayload($resolved[1], $resolved[2])]);
    }

    public function downloadPdf(Request $request, string $receiptId): HttpResponse|JsonResponse
    {
        $resolved = $this->findAndAuthorizeReceipt($request, $receiptId);
        if ($resolved instanceof JsonResponse) {
            return $resolved;
        }
        [, $tenant, $receipt] = $resolved;

        $bytes = $this->pdfGenerator->generate($tenant, $receipt);
        $filename = A4PdfHelper::sanitizePdfFilename((string) $receipt->receipt_number, 'customer-receipt');

        return response($bytes, Response::HTTP_OK, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'attachment; filename="'.$filename.'"',
        ]);
    }

    public function downloadPaymentProof(Request $request, string $receiptId): StreamedResponse|JsonResponse
    {
        $resolved = $this->findAndAuthorizeReceipt($request, $receiptId);
        if ($resolved instanceof JsonResponse) {
            return $resolved;
        }
        [, $tenant, $receipt] = $resolved;

        return $this->paymentProofStorage->downloadResponse(
            $tenant->id,
            $receipt->payment_proof_attachment_key,
            $receipt->receipt_number.'-proof',
        );
    }

    public function store(CreateCustomerReceiptRequest $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $data = $request->validated();
        $requestedBranchId = isset($data['branch_id']) && is_string($data['branch_id']) ? $data['branch_id'] : null;

        $auth = $this->accessGuard->authorize($tenant, $actor, ['sales.verify_ar'], $requestedBranchId, true, true);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'ar_receipt');
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $storedProofKey = null;
        if ($request->hasFile('payment_proof')) {
            $file = $request->file('payment_proof');
            if ($file !== null) {
                $storedProofKey = $this->paymentProofStorage->store($tenant->id, 'sales/ar-receipts', (string) $data['customer_id'], $file);
                if ($storedProofKey !== null) {
                    $data['payment_proof_attachment_key'] = $storedProofKey;
                }
            }
        }

        $result = $this->createReceiptAction->execute($tenant, $branch, $actor, $data, $request->ip());
        if (! $result['ok']) {
            $this->paymentProofStorage->delete($storedProofKey);
        }

        return $result['ok']
            ? response()->json(['data' => $this->resource->detailPayload($tenant, $result['receipt']), 'owner_approved' => $result['owner_approved']], Response::HTTP_CREATED)
            : $this->respondFailure($result, $request, $actor, 'ar_receipt');
    }

    /** @return array{0: User, 1: Tenant, 2: ArReceipt}|JsonResponse */
    private function findAndAuthorizeReceipt(Request $request, string $receiptId): array|JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $receipt = ArReceipt::query()->where('tenant_id', $tenant->id)->find($receiptId);
        if (! $receipt instanceof ArReceipt) {
            return response()->json(['error' => 'RECEIPT_NOT_FOUND', 'message' => 'Customer receipt not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize($tenant, $actor, self::VIEW_PERMISSIONS, $receipt->branch_id, false, false);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'ar_receipt', $receipt->id);
        }

        return [$actor, $tenant, $receipt];
    }

    private function resolveRequestedBranchId(Request $request): ?string
    {
        $branchId = $request->query('branch_id') ?? $request->input('branch_id');

        return is_string($branchId) && trim($branchId) !== '' ? trim($branchId) : null;
    }
}
