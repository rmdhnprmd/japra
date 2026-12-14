<?php

declare(strict_types=1);

namespace App\Http\Controllers\Purchasing;

use App\Actions\Purchasing\ManagePurchaseOrderAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Purchasing\CreatePurchaseOrderWhatsappLinkRequest;
use App\Http\Requests\Purchasing\SendPurchaseOrderEmailRequest;
use App\Http\Resources\Purchasing\PurchaseOrderResource;
use App\Models\PurchaseOrder;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Purchasing\PurchasingScopedDocumentLookup;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Illuminate\Support\Arr;
use Symfony\Component\HttpFoundation\Response;

final class PurchaseOrderShareController extends Controller
{
    private const VIEW_PERMISSIONS = ['purchasing.view', 'purchasing.create_po', 'purchasing.receive_grn', 'purchasing.verify_3way'];

    public function __construct(
        private readonly ManagePurchaseOrderAction $managePo,
        private readonly PurchaseOrderResource $resource,
        private readonly PurchasingScopedDocumentLookup $documentLookup,
    ) {}

    public function downloadPdf(Request $request, string $poId): HttpResponse|JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $resolved = $this->documentLookup->authorizeAndFindPurchaseOrder($tenant, $actor, $poId, self::VIEW_PERMISSIONS, false, false);
        if (! $resolved['ok']) {
            return $this->respondFailure($resolved, $request, $actor, 'purchase_order', $poId);
        }

        $result = $this->managePo->generatePdf($tenant, $resolved['po']);
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'purchase_order', $resolved['po']->id);
        }

        return response($result['bytes'], Response::HTTP_OK, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'attachment; filename="'.$result['filename'].'"',
        ]);
    }

    public function sendEmail(SendPurchaseOrderEmailRequest $request, string $poId): JsonResponse
    {
        return $this->runShareMutation(
            $request,
            $poId,
            fn (Tenant $t, User $u, PurchaseOrder $po): array => $this->managePo->sendEmail($t, $u, $po, $request->validated(), $request->ip()),
            static fn (array $r): array => ['recipient_email' => $r['recipient_email']],
        );
    }

    public function createWhatsappLink(CreatePurchaseOrderWhatsappLinkRequest $request, string $poId): JsonResponse
    {
        return $this->runShareMutation(
            $request,
            $poId,
            fn (Tenant $t, User $u, PurchaseOrder $po): array => $this->managePo->createWhatsappLink($t, $u, $po, $request->validated(), $request->ip()),
            static fn (array $r): array => Arr::only($r, ['signed_pdf_url', 'expires_at', 'whatsapp_url', 'message_text', 'recipient_phone', 'filename']),
        );
    }

    /**
     * @param  callable(Tenant, User, PurchaseOrder): array<string, mixed>  $action
     * @param  callable(array<string, mixed>): array<string, mixed>  $extraFields
     */
    private function runShareMutation(Request $request, string $poId, callable $action, callable $extraFields): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $resolved = $this->documentLookup->authorizeAndFindPurchaseOrder($tenant, $actor, $poId, ['purchasing.create_po'], true, true);
        if (! $resolved['ok']) {
            return $this->respondFailure($resolved, $request, $actor, 'purchase_order', $poId);
        }

        $result = $action($tenant, $actor, $resolved['po']);
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'purchase_order', $resolved['po']->id);
        }

        return response()->json([
            'data' => $this->resource->formatMutationOrder($result['po'], $tenant),
            ...$extraFields($result),
        ]);
    }
}
