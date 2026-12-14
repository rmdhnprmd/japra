<?php

declare(strict_types=1);

namespace App\Http\Controllers\Purchasing;

use App\Actions\Purchasing\SupplierBillAttachmentAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Purchasing\UploadSupplierBillAttachmentRequest;
use App\Http\Resources\Purchasing\SupplierBillResource;
use App\Services\Pdf\A4PdfHelper;
use App\Services\Purchasing\PurchasingScopedDocumentLookup;
use App\Services\Purchasing\SupplierBillPdfGenerator;
use App\Services\Shared\PaymentProofStorageService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Illuminate\Http\UploadedFile;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

final class SupplierBillDocumentController extends Controller
{
    private const VIEW_PERMISSIONS = ['purchasing.view', 'purchasing.create_po', 'purchasing.verify_3way', 'purchasing.pay_bill'];

    public function __construct(
        private readonly SupplierBillAttachmentAction $attachmentAction,
        private readonly SupplierBillResource $resource,
        private readonly PurchasingScopedDocumentLookup $documentLookup,
        private readonly SupplierBillPdfGenerator $pdfGenerator,
        private readonly PaymentProofStorageService $attachmentStorage,
    ) {}

    public function downloadPdf(Request $request, string $billId): HttpResponse|JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $resolved = $this->documentLookup->authorizeAndFindBill($tenant, $actor, $billId, self::VIEW_PERMISSIONS);
        if (! $resolved['ok']) {
            return $this->respondFailure($resolved, $request, $actor, 'supplier_bill', $billId);
        }

        $bytes = $this->pdfGenerator->generate($tenant, $resolved['bill']);
        $filename = A4PdfHelper::sanitizePdfFilename((string) $resolved['bill']->bill_number, 'supplier-bill');

        return response($bytes, Response::HTTP_OK, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'attachment; filename="'.$filename.'"',
        ]);
    }

    public function uploadAttachment(UploadSupplierBillAttachmentRequest $request, string $billId): JsonResponse
    {
        $file = $request->file('attachment');
        if (! $file instanceof UploadedFile) {
            return response()->json([
                'error' => 'ATTACHMENT_REQUIRED',
                'message' => 'Attachment file is required.',
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        [$actor, $tenant] = $this->resolveTenant($request);
        $resolved = $this->documentLookup->authorizeAndFindMutableBill($tenant, $actor, $billId);
        if (! $resolved['ok']) {
            return $this->respondFailure($resolved, $request, $actor, 'supplier_bill', $billId);
        }

        $result = $this->attachmentAction->upload($tenant, $actor, $resolved['bill'], $file, $request->ip());

        return $result['ok']
            ? response()->json(['data' => $this->resource->formatMutationBill($result['bill'])])
            : $this->respondFailure($result, $request, $actor, 'supplier_bill', $resolved['bill']->id);
    }

    public function downloadAttachment(Request $request, string $billId): StreamedResponse|JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $resolved = $this->documentLookup->authorizeAndFindBill($tenant, $actor, $billId, self::VIEW_PERMISSIONS);

        return ! $resolved['ok']
            ? $this->respondFailure($resolved, $request, $actor, 'supplier_bill', $billId)
            : $this->attachmentStorage->downloadResponse($tenant->id, $resolved['bill']->attachment_key, $resolved['bill']->bill_number.'-invoice');
    }
}
