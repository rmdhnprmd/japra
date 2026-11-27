<?php

declare(strict_types=1);

namespace App\Http\Controllers\Public;

use App\Actions\Purchasing\ManagePurchaseOrderAction;
use App\Http\Controllers\Controller;
use App\Models\PurchaseOrder;
use App\Models\Tenant;
use App\Services\Purchasing\PurchaseOrderPdfGenerator;
use App\Services\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Unauthenticated temporary-signed PDF endpoint for supplier WhatsApp PO sharing.
 * Protected by HMAC-SHA256 Laravel URL signature + PostgreSQL FORCE RLS scoping.
 */
final class PublicPurchaseOrderPdfController extends Controller
{
    public function __construct(
        private readonly PurchaseOrderPdfGenerator $pdfGenerator,
        private readonly TenantContext $tenantContext,
    ) {}

    public function show(Request $request, string $poId): HttpResponse|JsonResponse
    {
        if (! $request->hasValidSignature()) {
            return response()->json([
                'error' => 'INVALID_OR_EXPIRED_PO_LINK',
                'message' => 'Tautan PDF Purchase Order ini tidak valid atau sudah kedaluwarsa.',
            ], Response::HTTP_FORBIDDEN);
        }

        $tenantId = trim((string) $request->query('tenant', ''));
        if (! Uuid::isValid($tenantId) || ! Uuid::isValid($poId)) {
            return response()->json([
                'error' => 'INVALID_PO_LINK_PARAMETERS',
                'message' => 'Parameter tautan Purchase Order tidak valid.',
            ], Response::HTTP_BAD_REQUEST);
        }

        $conn = DB::connection('pgsql_write');

        $result = $conn->transaction(function () use ($conn, $tenantId, $poId): array {
            $conn->statement("SELECT set_config('app.current_tenant_id', ?, true)", [$tenantId]);
            $this->tenantContext->set(tenantId: $tenantId, connectionName: 'pgsql_write');

            try {
                /** @var Tenant|null $tenant */
                $tenant = Tenant::on('pgsql_write')->find($tenantId);
                if (! $tenant instanceof Tenant) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_NOT_FOUND,
                        'error' => 'PO_NOT_FOUND',
                        'message' => 'Purchase Order tidak ditemukan.',
                    ];
                }

                /** @var PurchaseOrder|null $po */
                $po = PurchaseOrder::on('pgsql_write')
                    ->with(['branch', 'supplier', 'creator', 'approver', 'lines.product'])
                    ->where('tenant_id', $tenantId)
                    ->find($poId);

                if (! $po instanceof PurchaseOrder) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_NOT_FOUND,
                        'error' => 'PO_NOT_FOUND',
                        'message' => 'Purchase Order tidak ditemukan.',
                    ];
                }

                if (! in_array($po->status, ManagePurchaseOrderAction::SHAREABLE_STATUSES, true)) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_GONE,
                        'error' => 'PO_NOT_SHAREABLE',
                        'message' => 'Dokumen PDF Purchase Order tidak tersedia pada status saat ini.',
                    ];
                }

                return [
                    'ok' => true,
                    'filename' => $po->po_number.'.pdf',
                    'bytes' => $this->pdfGenerator->generate($tenant, $po),
                ];
            } finally {
                $this->tenantContext->clear();
            }
        });

        if (! $result['ok']) {
            return response()->json([
                'error' => $result['error'],
                'message' => $result['message'],
            ], $result['status']);
        }

        return response($result['bytes'], Response::HTTP_OK, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'inline; filename="'.$result['filename'].'"',
            'Cache-Control' => 'private, no-store, max-age=0',
            'X-Robots-Tag' => 'noindex, nofollow',
        ]);
    }
}
