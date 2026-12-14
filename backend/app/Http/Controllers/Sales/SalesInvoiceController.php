<?php

declare(strict_types=1);

namespace App\Http\Controllers\Sales;

use App\Actions\Sales\CreateSalesInvoiceAction;
use App\Actions\Sales\VerifyArAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Sales\RequestArVerificationRequest;
use App\Http\Requests\Sales\StoreSalesInvoiceRequest;
use App\Http\Requests\Sales\VerifyArRequest;
use App\Http\Resources\Sales\SalesInvoiceResource;
use App\Models\Branch;
use App\Models\SalesInvoice;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Pdf\A4PdfHelper;
use App\Services\Sales\SalesExportCsvGenerator;
use App\Services\Sales\SalesInvoiceAccessResolver;
use App\Services\Sales\SalesInvoicePdfGenerator;
use App\Services\Shared\PaymentProofStorageService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Symfony\Component\HttpFoundation\Response;

final class SalesInvoiceController extends Controller
{
    public function __construct(
        private readonly SalesInvoiceAccessResolver $access,
        private readonly CreateSalesInvoiceAction $createInvoice,
        private readonly VerifyArAction $verifyArAction,
        private readonly SalesInvoicePdfGenerator $pdfGenerator,
        private readonly SalesInvoiceResource $resource,
        private readonly SalesExportCsvGenerator $csvGenerator,
        private readonly PaymentProofStorageService $paymentProofStorage,
    ) {}

    public function index(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->access->authorizeBranch($tenant, $actor, $this->access->permissionsFor('view', $tenant, $actor), $request->query('branch_id') ? (string) $request->query('branch_id') : null, false, false);

        return $auth['ok'] ? $this->resource->indexResponse($request, $tenant, $auth['branch']) : $this->respondFailure($auth, $request, $actor, 'sales_invoice');
    }

    public function exportCsv(Request $request): HttpResponse|JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->access->authorizeBranch($tenant, $actor, $this->access->permissionsFor('view', $tenant, $actor), $request->query('branch_id') ? (string) $request->query('branch_id') : null, false, false);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'sales_invoice');
        }
        $branch = $auth['branch'] instanceof Branch ? $auth['branch'] : null;

        return $this->csvGenerator->invoicesResponse($this->resource->exportRows($request, $tenant, $branch), $branch);
    }

    public function show(Request $request, string $invoiceId): JsonResponse
    {
        /** @var JsonResponse */
        return $this->withInvoice($request, $invoiceId, 'view', false, $this->resource->relations(), function (Tenant $tenant, User $actor, SalesInvoice $inv): JsonResponse {
            return response()->json(['data' => $this->resource->detailPayload($tenant, $actor, $inv)]);
        });
    }

    public function downloadPdf(Request $request, string $invoiceId): HttpResponse|JsonResponse
    {
        return $this->withInvoice($request, $invoiceId, 'view', false, [], function (Tenant $tenant, User $actor, SalesInvoice $inv): HttpResponse {
            $filename = A4PdfHelper::sanitizePdfFilename((string) $inv->invoice_number, 'sales-invoice');

            return response($this->pdfGenerator->generate($tenant, $inv), Response::HTTP_OK, [
                'Content-Type' => 'application/pdf',
                'Content-Disposition' => 'attachment; filename="'.$filename.'"',
            ]);
        });
    }

    public function store(StoreSalesInvoiceRequest $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $data = $request->validated();
        $branchId = isset($data['branch_id']) ? (string) $data['branch_id'] : null;
        $auth = $this->access->authorizeBranch($tenant, $actor, $this->access->mutationPermissions($tenant, $actor), $branchId, true, true);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'sales_invoice');
        }
        $key = $request->header('Idempotency-Key') ? (string) $request->header('Idempotency-Key') : null;
        $result = $this->createInvoice->execute($tenant, $auth['branch'], $actor, $data, $key, $request->ip());

        return $result['ok']
            ? response()->json(['data' => $this->resource->serializeInvoice($tenant, $result['invoice'])], Response::HTTP_CREATED)
            : $this->respondFailure($result, $request, $actor, 'sales_invoice');
    }

    public function issue(Request $request, string $invoiceId): JsonResponse
    {
        return $this->runMutation($request, $invoiceId, 'mutation', fn (Tenant $t, Branch $b, User $a, SalesInvoice $inv): array => $this->createInvoice->issue($t, $b, $a, $inv, $request->ip()));
    }

    public function cancel(Request $request, string $invoiceId): JsonResponse
    {
        return $this->runMutation($request, $invoiceId, 'mutation', fn (Tenant $t, Branch $b, User $a, SalesInvoice $inv): array => $this->createInvoice->cancel($t, $b, $a, $inv, $request->ip()));
    }

    public function verifyAr(VerifyArRequest $request, string $invoiceId): JsonResponse
    {
        return $this->runMutation(
            $request,
            $invoiceId,
            'verify_ar',
            fn (Tenant $t, Branch $b, User $a, SalesInvoice $inv): array => $this->executeWithOptionalPaymentProof(
                $t,
                $inv,
                $request,
                $request->validated(),
                fn (array $payload): array => $this->verifyArAction->verify($t, $b, $a, $inv, $payload, $request->ip()),
            ),
            fn (Tenant $t, array $res): array => $this->resource->verifiedPayload($t, $res['invoice'], $res['owner_approved']),
        );
    }

    public function requestArVerification(RequestArVerificationRequest $request, string $invoiceId): JsonResponse
    {
        return $this->runMutation(
            $request,
            $invoiceId,
            'escalate',
            fn (Tenant $t, Branch $b, User $a, SalesInvoice $inv): array => $this->executeWithOptionalPaymentProof(
                $t,
                $inv,
                $request,
                $request->validated(),
                fn (array $payload): array => $this->verifyArAction->requestEscalatedVerification($t, $b, $a, $inv, $payload, $request->ip()),
            ),
            fn (Tenant $t, array $res): array => $this->resource->escalatedPayload($res['approval_item']->id),
        );
    }

    public function arReferenceContext(Request $request, string $invoiceId): JsonResponse
    {
        /** @var JsonResponse */
        return $this->withInvoice($request, $invoiceId, 'ar_ref', false, [], function (Tenant $t, User $a, SalesInvoice $inv) use ($request): JsonResponse {
            return response()->json(['data' => $this->resource->arReferenceContext($request, $t, $inv)]);
        });
    }

    /**
     * @param  array<string, mixed>  $validated
     * @param  callable(array<string, mixed>): array<string, mixed>  $executor
     * @return array<string, mixed>
     */
    private function executeWithOptionalPaymentProof(
        Tenant $tenant,
        SalesInvoice $invoice,
        Request $request,
        array $validated,
        callable $executor,
    ): array {
        $storedProofKey = null;
        if ($request->hasFile('payment_proof')) {
            $file = $request->file('payment_proof');
            if ($file !== null) {
                $storedProofKey = $this->paymentProofStorage->store($tenant->id, 'sales/ar-receipts', $invoice->id, $file);
                if ($storedProofKey !== null) {
                    $validated['payment_proof_attachment_key'] = $storedProofKey;
                }
            }
        }

        $result = $executor($validated);
        if (! ($result['ok'] ?? false)) {
            $this->paymentProofStorage->delete($storedProofKey);
        }

        return $result;
    }

    /** @param callable(Tenant, Branch, User, SalesInvoice): array<string, mixed> $action */
    private function runMutation(Request $request, string $invoiceId, string $scope, callable $action, ?callable $payload = null): JsonResponse
    {
        /** @var JsonResponse */
        return $this->withInvoice($request, $invoiceId, $scope, true, [], function (Tenant $t, User $a, SalesInvoice $inv, Branch $b) use ($request, $action, $payload): JsonResponse {
            $result = $action($t, $b, $a, $inv);

            return $result['ok']
                ? response()->json($payload !== null ? $payload($t, $result) : ['data' => $this->resource->serializeInvoice($t, $result['invoice'])])
                : $this->respondFailure($result, $request, $a, 'sales_invoice', $inv->id);
        });
    }

    /** @param list<string> $with */
    private function withInvoice(Request $request, string $invoiceId, string $scope, bool $isMutation, array $with, callable $callback): HttpResponse|JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $resolved = $this->access->findAndAuthorize($request, $tenant, $actor, $invoiceId, $scope, $isMutation, $with);
        if (! $resolved['ok']) {
            return $this->respondFailure($resolved, $request, $actor, 'sales_invoice', $resolved['target_id'] ?? null);
        }

        return $callback($tenant, $actor, $resolved['invoice'], $resolved['branch']);
    }
}
