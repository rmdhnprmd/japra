<?php

declare(strict_types=1);

namespace App\Http\Controllers\Purchasing;

use App\Actions\Purchasing\CreateApPaymentAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Purchasing\CreateApPaymentRequest;
use App\Http\Resources\Purchasing\ApPaymentResource;
use App\Models\ApPayment;
use App\Models\Branch;
use App\Models\Supplier;
use App\Models\Tenant;
use App\Services\Pdf\A4PdfHelper;
use App\Services\Purchasing\ApPaymentContextService;
use App\Services\Purchasing\ApPaymentPdfGenerator;
use App\Services\Purchasing\PurchasingExportCsvGenerator;
use App\Services\Rbac\OperationalAccessGuard;
use App\Services\Shared\PaymentProofStorageService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Handles standalone AP Payments (multi-bill disbursements & supplier deposits / DP PO).
 */
final class ApPaymentController extends Controller
{
    private const VIEW_PERMS = ['purchasing.view', 'purchasing.create_po', 'purchasing.verify_3way', 'purchasing.pay_bill', 'finance.view', 'finance.pay_disbursement'];

    private const WRITE_PERMS = ['purchasing.pay_bill', 'finance.pay_disbursement', 'approvals.approve_level1'];

    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly ApPaymentResource $resource,
        private readonly CreateApPaymentAction $createPaymentAction,
        private readonly ApPaymentContextService $contextService,
        private readonly ApPaymentPdfGenerator $pdfGenerator,
        private readonly PurchasingExportCsvGenerator $csvGenerator,
        private readonly PaymentProofStorageService $paymentProofStorage,
    ) {}

    public function index(Request $request): JsonResponse
    {
        return $this->authorizeCollection($request, fn (Tenant $t, ?Branch $b): JsonResponse => $this->resource->indexResponse($request, $t, $b));
    }

    public function exportCsv(Request $request): HttpResponse|JsonResponse
    {
        return $this->authorizeCollection($request, fn (Tenant $t, ?Branch $b): HttpResponse => $this->csvGenerator->apPaymentsResponse($this->resource->exportRows($request, $t, $b), $b));
    }

    public function supplierContext(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $supplierId = trim((string) $request->query('supplier_id', ''));
        if ($supplierId === '') {
            return response()->json(['error' => 'SUPPLIER_ID_REQUIRED', 'message' => 'supplier_id query parameter is required.'], Response::HTTP_UNPROCESSABLE_ENTITY);
        }
        $auth = $this->accessGuard->authorize($tenant, $actor, self::VIEW_PERMS, $this->branchId($request), true, false);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'supplier', $supplierId);
        }
        $supplier = Supplier::query()->where('tenant_id', $tenant->id)->find($supplierId);
        if (! $supplier instanceof Supplier) {
            return response()->json(['error' => 'SUPPLIER_NOT_FOUND', 'message' => 'Supplier not found.'], Response::HTTP_NOT_FOUND);
        }
        /** @var Branch $branch */
        $branch = $auth['branch'];

        return response()->json(['data' => $this->contextService->buildContext($tenant, $branch, $supplier)]);
    }

    public function show(Request $request, string $paymentId): JsonResponse
    {
        return $this->withAuthorizedPayment($request, $paymentId, fn (Tenant $t, ApPayment $p): JsonResponse => response()->json(['data' => $this->resource->detailPayload($t, $p)]));
    }

    public function downloadPdf(Request $request, string $paymentId): HttpResponse|JsonResponse
    {
        return $this->withAuthorizedPayment($request, $paymentId, function (Tenant $t, ApPayment $p): HttpResponse {
            $filename = A4PdfHelper::sanitizePdfFilename((string) $p->payment_number, 'ap-payment');

            return response($this->pdfGenerator->generate($t, $p), Response::HTTP_OK, ['Content-Type' => 'application/pdf', 'Content-Disposition' => 'attachment; filename="'.$filename.'"']);
        });
    }

    public function downloadPaymentProof(Request $request, string $paymentId): StreamedResponse|JsonResponse
    {
        return $this->withAuthorizedPayment($request, $paymentId, fn (Tenant $t, ApPayment $p): StreamedResponse => $this->paymentProofStorage->downloadResponse($t->id, $p->payment_proof_attachment_key, $p->payment_number.'-proof'));
    }

    public function store(CreateApPaymentRequest $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $data = $request->validated();
        $auth = $this->accessGuard->authorize($tenant, $actor, self::WRITE_PERMS, is_string($data['branch_id'] ?? null) ? $data['branch_id'] : null, true, true);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'ap_payment');
        }
        /** @var Branch $branch */
        $branch = $auth['branch'];
        $storedProofKey = ($request->hasFile('payment_proof') && ($file = $request->file('payment_proof')) !== null)
            ? $this->paymentProofStorage->store($tenant->id, 'purchasing/ap-payments', (string) $data['supplier_id'], $file)
            : null;
        if ($storedProofKey !== null) {
            $data['payment_proof_attachment_key'] = $storedProofKey;
        }
        $result = $this->createPaymentAction->execute($tenant, $branch, $actor, $data, $request->ip());
        if (! $result['ok']) {
            $this->paymentProofStorage->delete($storedProofKey);

            return $this->respondFailure($result, $request, $actor, 'ap_payment');
        }

        return response()->json(['data' => $this->resource->detailPayload($tenant, $result['payment'])], Response::HTTP_CREATED);
    }

    /** @param callable(Tenant, ?Branch): (JsonResponse|HttpResponse) $callback */
    private function authorizeCollection(Request $request, callable $callback): JsonResponse|HttpResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize($tenant, $actor, self::VIEW_PERMS, $this->branchId($request), false, false);

        return ! $auth['ok'] ? $this->respondFailure($auth, $request, $actor, 'ap_payment') : $callback($tenant, $auth['branch'] instanceof Branch ? $auth['branch'] : null);
    }

    /** @param callable(Tenant, ApPayment): (JsonResponse|HttpResponse|StreamedResponse) $callback */
    private function withAuthorizedPayment(Request $request, string $paymentId, callable $callback): JsonResponse|HttpResponse|StreamedResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $payment = ApPayment::query()->where('tenant_id', $tenant->id)->find($paymentId);
        if (! $payment instanceof ApPayment) {
            return response()->json(['error' => 'PAYMENT_NOT_FOUND', 'message' => 'AP Payment not found.'], Response::HTTP_NOT_FOUND);
        }
        $auth = $this->accessGuard->authorize($tenant, $actor, self::VIEW_PERMS, $payment->branch_id, false, false);

        return ! $auth['ok'] ? $this->respondFailure($auth, $request, $actor, 'ap_payment', $payment->id) : $callback($tenant, $payment);
    }

    private function branchId(Request $request): ?string
    {
        $branchId = $request->query('branch_id') ?? $request->input('branch_id');

        return is_string($branchId) && trim($branchId) !== '' ? trim($branchId) : null;
    }
}
