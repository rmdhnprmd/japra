<?php

declare(strict_types=1);

namespace App\Http\Controllers\Public;

use App\Http\Controllers\Controller;
use App\Models\PayrollBatch;
use App\Models\PayrollBatchItem;
use App\Models\Tenant;
use App\Services\Hr\PayslipPdfService;
use App\Services\SecurityAuditLogger;
use App\Services\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Unauthenticated temporary-signed Payslip PDF download endpoint for WhatsApp delivery.
 * Protected by HMAC-SHA256 Laravel URL signature + PostgreSQL FORCE RLS + optional PDF password.
 */
final class PublicPayslipPdfController extends Controller
{
    public function __construct(
        private readonly PayslipPdfService $payslipPdf,
        private readonly SecurityAuditLogger $auditLogger,
        private readonly TenantContext $tenantContext,
    ) {}

    public function show(Request $request, string $batchId, string $itemId): HttpResponse|JsonResponse
    {
        if (! $request->hasValidSignature()) {
            return response()->json([
                'error' => 'INVALID_OR_EXPIRED_PAYSLIP_LINK',
                'message' => 'Tautan Slip Gaji PDF tidak valid atau sudah kedaluwarsa.',
            ], Response::HTTP_FORBIDDEN);
        }

        $tenantId = trim((string) $request->query('tenant', ''));
        if (! Uuid::isValid($tenantId) || ! Uuid::isValid($batchId) || ! Uuid::isValid($itemId)) {
            return response()->json([
                'error' => 'INVALID_PAYSLIP_LINK_PARAMETERS',
                'message' => 'Parameter tautan Slip Gaji tidak valid.',
            ], Response::HTTP_BAD_REQUEST);
        }

        $conn = DB::connection('pgsql_write');

        $result = $conn->transaction(function () use ($conn, $request, $tenantId, $batchId, $itemId): array {
            $conn->statement("SELECT set_config('app.current_tenant_id', ?, true)", [$tenantId]);
            $this->tenantContext->set(tenantId: $tenantId, connectionName: 'pgsql_write');

            try {
                /** @var Tenant|null $tenant */
                $tenant = Tenant::query()->find($tenantId);
                if (! $tenant instanceof Tenant) {
                    return ['ok' => false, 'status' => Response::HTTP_NOT_FOUND];
                }

                /** @var PayrollBatch|null $batch */
                $batch = PayrollBatch::query()
                    ->where('tenant_id', $tenantId)
                    ->find($batchId);
                if (! $batch instanceof PayrollBatch) {
                    return ['ok' => false, 'status' => Response::HTTP_NOT_FOUND];
                }

                /** @var PayrollBatchItem|null $item */
                $item = PayrollBatchItem::query()
                    ->where('tenant_id', $tenantId)
                    ->where('payroll_batch_id', $batch->id)
                    ->with('employee')
                    ->find($itemId);
                if (! $item instanceof PayrollBatchItem) {
                    return ['ok' => false, 'status' => Response::HTTP_NOT_FOUND];
                }

                $rendered = $this->payslipPdf->generate(
                    tenant: $tenant,
                    batch: $batch,
                    item: $item,
                    actor: null,
                    ipAddress: $request->ip(),
                    purpose: 'PAYSLIP_SIGNED_WHATSAPP_DOWNLOAD',
                );

                $this->auditLogger->logTenantEvent(
                    tenantId: $tenantId,
                    branchId: $batch->branch_id,
                    actorId: null,
                    eventType: 'PAYSLIP_PDF_SIGNED_DOWNLOADED',
                    targetType: 'payroll_batch_item',
                    targetId: $item->id,
                    auditMetadata: [
                        'payroll_batch_id' => $batch->id,
                        'employee_id' => $item->employee_id,
                        'password_protected' => $rendered['password_protected'],
                    ],
                    ipAddress: $request->ip(),
                );

                return ['ok' => true, 'rendered' => $rendered];
            } finally {
                $this->tenantContext->clear();
            }
        });

        if (! $result['ok']) {
            return response()->json([
                'error' => 'PAYSLIP_NOT_FOUND',
                'message' => 'Slip gaji tidak ditemukan.',
            ], $result['status']);
        }

        $rendered = $result['rendered'];

        return response($rendered['pdf_bytes'], Response::HTTP_OK, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'attachment; filename="'.$rendered['filename'].'"',
            'Cache-Control' => 'no-store, no-cache, must-revalidate, private',
        ]);
    }
}
