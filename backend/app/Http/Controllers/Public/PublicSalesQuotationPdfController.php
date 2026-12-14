<?php

declare(strict_types=1);

namespace App\Http\Controllers\Public;

use App\Actions\Sales\ManageSalesQuotationAction;
use App\Http\Controllers\Controller;
use App\Models\SalesQuotation;
use App\Models\Tenant;
use App\Services\Pdf\A4PdfHelper;
use App\Services\Sales\SalesQuotationPdfGenerator;
use App\Services\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Unauthenticated temporary-signed PDF endpoint for customer WhatsApp Quotation sharing.
 * Protected by HMAC-SHA256 Laravel URL signature + PostgreSQL FORCE RLS scoping.
 */
final class PublicSalesQuotationPdfController extends Controller
{
    public function __construct(
        private readonly SalesQuotationPdfGenerator $pdfGenerator,
        private readonly TenantContext $tenantContext,
    ) {}

    public function show(Request $request, string $quotationId): HttpResponse|JsonResponse
    {
        if (! $request->hasValidSignature()) {
            return response()->json([
                'error' => 'INVALID_OR_EXPIRED_QUOTATION_LINK',
                'message' => 'Tautan PDF Sales Quotation ini tidak valid atau sudah kedaluwarsa.',
            ], Response::HTTP_FORBIDDEN);
        }

        $tenantId = trim((string) $request->query('tenant', ''));
        if (! Uuid::isValid($tenantId) || ! Uuid::isValid($quotationId)) {
            return response()->json([
                'error' => 'INVALID_QUOTATION_LINK_PARAMETERS',
                'message' => 'Parameter tautan Sales Quotation tidak valid.',
            ], Response::HTTP_BAD_REQUEST);
        }

        $conn = DB::connection('pgsql_write');

        $result = $conn->transaction(function () use ($conn, $tenantId, $quotationId): array {
            $conn->statement("SELECT set_config('app.current_tenant_id', ?, true)", [$tenantId]);
            $this->tenantContext->set(tenantId: $tenantId, connectionName: 'pgsql_write');

            try {
                /** @var Tenant|null $tenant */
                $tenant = Tenant::on('pgsql_write')->find($tenantId);
                if (! $tenant instanceof Tenant) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_NOT_FOUND,
                        'error' => 'QUOTATION_NOT_FOUND',
                        'message' => 'Sales Quotation tidak ditemukan.',
                    ];
                }

                /** @var SalesQuotation|null $sq */
                $sq = SalesQuotation::on('pgsql_write')
                    ->with(['branch.businessUnit', 'customer', 'creator.roles', 'lines.product'])
                    ->where('tenant_id', $tenantId)
                    ->find($quotationId);

                if (! $sq instanceof SalesQuotation) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_NOT_FOUND,
                        'error' => 'QUOTATION_NOT_FOUND',
                        'message' => 'Sales Quotation tidak ditemukan.',
                    ];
                }

                if (! in_array($sq->status, ManageSalesQuotationAction::PUBLIC_PDF_STATUSES, true)) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_GONE,
                        'error' => 'QUOTATION_NOT_SHAREABLE',
                        'message' => 'Dokumen PDF Sales Quotation tidak tersedia pada status saat ini.',
                    ];
                }

                return [
                    'ok' => true,
                    'filename' => A4PdfHelper::sanitizePdfFilename((string) $sq->quotation_number, 'sales-quotation'),
                    'bytes' => $this->pdfGenerator->generate($tenant, $sq),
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
