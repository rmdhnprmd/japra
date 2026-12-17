<?php

declare(strict_types=1);

namespace App\Http\Controllers\Sales;

use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\NsfpAllocation;
use App\Models\SalesInvoice;
use App\Models\Tenant;
use App\Services\Finance\DjpExportService;
use App\Services\Rbac\OperationalAccessGuard;
use App\Services\Sales\NsfpAllocationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

final class NsfpAllocationController extends Controller
{
    private const VIEW_PERMISSIONS = ['sales.view', 'sales.create_invoice', 'finance.view', 'finance.reconcile_bank'];

    private const MANAGE_PERMISSIONS = ['sales.create_invoice', 'finance.reconcile_bank'];

    private const EXPORT_PERMISSIONS = ['sales.export', 'finance.export', 'finance.view'];

    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly NsfpAllocationService $nsfpService,
        private readonly DjpExportService $djpExport,
    ) {}

    public function index(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize($tenant, $actor, self::VIEW_PERMISSIONS, $request->query('branch_id') ? (string) $request->query('branch_id') : null, false, false);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'nsfp_allocation');
        }

        $branch = $auth['branch'] instanceof Branch ? $auth['branch'] : null;

        $allocations = NsfpAllocation::query()
            ->with('branch:id,code,name')
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where(static fn ($sub) => $sub->where('branch_id', $branch->id)->orWhereNull('branch_id')))
            ->orderByDesc('fiscal_year')
            ->orderByDesc('created_at')
            ->get()
            ->map(static fn (NsfpAllocation $pool): array => self::serialize($pool))
            ->values()
            ->all();

        return response()->json(['data' => $allocations]);
    }

    public function store(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $requestedBranchId = $request->input('branch_id') ? (string) $request->input('branch_id') : null;
        $auth = $this->accessGuard->authorize($tenant, $actor, self::MANAGE_PERMISSIONS, $requestedBranchId, true, false);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'nsfp_allocation');
        }

        $data = $request->validate([
            'branch_id' => ['nullable', 'uuid'],
            'fiscal_year' => ['required', 'integer', 'min:2000', 'max:2100'],
            'transaction_code' => ['nullable', 'string', 'max:3'],
            'prefix' => ['required', 'string', 'max:32'],
            'start_number' => ['required', 'integer', 'min:0'],
            'end_number' => ['required', 'integer', 'gte:start_number'],
            'zero_pad_length' => ['nullable', 'integer', 'min:4', 'max:16'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        if (! empty($data['branch_id']) && ! Branch::query()->where('tenant_id', $tenant->id)->where('id', $data['branch_id'])->exists()) {
            return response()->json(['error' => 'BRANCH_NOT_FOUND', 'message' => 'Branch not found.'], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $pool = NsfpAllocation::create([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $tenant->id,
            'branch_id' => $data['branch_id'] ?? null,
            'fiscal_year' => (int) $data['fiscal_year'],
            'transaction_code' => trim((string) ($data['transaction_code'] ?? '010')),
            'prefix' => trim((string) $data['prefix']),
            'start_number' => (int) $data['start_number'],
            'end_number' => (int) $data['end_number'],
            'next_number' => (int) $data['start_number'],
            'zero_pad_length' => (int) ($data['zero_pad_length'] ?? 8),
            'status' => 'ACTIVE',
            'notes' => $data['notes'] ?? null,
            'created_by' => $actor->id,
        ])->load('branch:id,code,name');

        return response()->json(['data' => self::serialize($pool)], Response::HTTP_CREATED);
    }

    public function update(Request $request, string $allocationId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize($tenant, $actor, self::MANAGE_PERMISSIONS, null, true, false);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'nsfp_allocation', $allocationId);
        }

        $pool = NsfpAllocation::query()->where('tenant_id', $tenant->id)->find($allocationId);
        if (! $pool instanceof NsfpAllocation) {
            return response()->json(['error' => 'NSFP_POOL_NOT_FOUND', 'message' => 'NSFP pool not found.'], Response::HTTP_NOT_FOUND);
        }

        $data = $request->validate([
            'status' => ['sometimes', 'string', 'in:ACTIVE,CLOSED'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        if (($data['status'] ?? null) === 'ACTIVE' && $pool->next_number > $pool->end_number) {
            return response()->json([
                'error' => 'NSFP_POOL_EXHAUSTED',
                'message' => 'Cannot reactivate an exhausted NSFP range.',
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $pool->forceFill($data)->save();

        return response()->json(['data' => self::serialize($pool->fresh('branch:id,code,name'))]);
    }

    public function allocateForInvoice(Request $request, string $invoiceId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize($tenant, $actor, self::MANAGE_PERMISSIONS, null, true, false);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'sales_invoice', $invoiceId);
        }

        $data = $request->validate([
            'nsfp_allocation_id' => ['nullable', 'uuid'],
            'tax_transaction_code' => ['nullable', 'string', 'max:4'],
            'tax_invoice_date' => ['nullable', 'date'],
        ]);

        return DB::transaction(function () use ($tenant, $invoiceId, $data): JsonResponse {
            $invoice = SalesInvoice::query()
                ->where('tenant_id', $tenant->id)
                ->lockForUpdate()
                ->find($invoiceId);

            if (! $invoice instanceof SalesInvoice) {
                return response()->json(['error' => 'INVOICE_NOT_FOUND', 'message' => 'Sales Invoice not found.'], Response::HTTP_NOT_FOUND);
            }

            if ($invoice->status === 'VOIDED') {
                return response()->json(['error' => 'INVOICE_VOIDED', 'message' => 'Cannot allocate NSFP to a voided invoice.'], Response::HTTP_UNPROCESSABLE_ENTITY);
            }

            if (is_string($invoice->tax_invoice_no) && trim($invoice->tax_invoice_no) !== '') {
                return response()->json([
                    'error' => 'NSFP_ALREADY_ALLOCATED',
                    'message' => "Invoice already has Faktur Pajak {$invoice->tax_invoice_no}.",
                ], Response::HTTP_UNPROCESSABLE_ENTITY);
            }

            $allocated = $this->nsfpService->allocateNext(
                tenantId: $tenant->id,
                branchId: $invoice->branch_id,
                preferredAllocationId: $data['nsfp_allocation_id'] ?? null,
                overrideTransactionCode: $data['tax_transaction_code'] ?? null,
            );

            if ($allocated === null) {
                return response()->json([
                    'error' => 'NSFP_POOL_EXHAUSTED',
                    'message' => 'No active NSFP range with remaining numbers is available.',
                ], Response::HTTP_UNPROCESSABLE_ENTITY);
            }

            $invoice->forceFill([
                'nsfp_allocation_id' => $allocated['allocation_id'],
                'tax_invoice_no' => $allocated['tax_invoice_no'],
                'tax_invoice_date' => $data['tax_invoice_date'] ?? $invoice->created_at?->toDateString() ?? now()->toDateString(),
                'tax_transaction_code' => $allocated['transaction_code'],
            ])->save();

            return response()->json([
                'data' => [
                    'sales_invoice_id' => $invoice->id,
                    'nsfp_allocation_id' => $invoice->nsfp_allocation_id,
                    'tax_invoice_no' => $invoice->tax_invoice_no,
                    'tax_invoice_date' => $invoice->tax_invoice_date?->toDateString(),
                    'tax_transaction_code' => $invoice->tax_transaction_code,
                ],
            ]);
        });
    }

    public function exportEfakturCsv(Request $request): HttpResponse|JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize($tenant, $actor, self::EXPORT_PERMISSIONS, $request->query('branch_id') ? (string) $request->query('branch_id') : null, false, false);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'nsfp_allocation');
        }

        $periodYm = $this->resolvePeriodYm($request);
        $branchId = $auth['branch'] instanceof Branch ? $auth['branch']->id : null;
        $csv = $this->djpExport->exportEfakturCsv($tenant->id, $branchId, $periodYm, 'OUTPUT');

        return response($csv, Response::HTTP_OK, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => "attachment; filename=\"efaktur-keluaran-{$periodYm}.csv\"",
        ]);
    }

    public function exportCoretaxXml(Request $request): HttpResponse|JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize($tenant, $actor, self::EXPORT_PERMISSIONS, $request->query('branch_id') ? (string) $request->query('branch_id') : null, false, false);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'nsfp_allocation');
        }

        $periodYm = $this->resolvePeriodYm($request);
        $branchId = $auth['branch'] instanceof Branch ? $auth['branch']->id : null;
        /** @var Tenant $tenant */
        $xml = $this->djpExport->exportCoretaxXml($tenant, $branchId, $periodYm, 'OUTPUT');

        return response($xml, Response::HTTP_OK, [
            'Content-Type' => 'application/xml; charset=UTF-8',
            'Content-Disposition' => "attachment; filename=\"coretax-faktur-keluaran-{$periodYm}.xml\"",
        ]);
    }

    private function resolvePeriodYm(Request $request): string
    {
        $raw = trim((string) $request->query('period_ym', now()->format('Y-m')));

        return preg_match('/^\d{4}-\d{2}$/', $raw) === 1 ? $raw : now()->format('Y-m');
    }

    /** @return array<string, mixed> */
    private static function serialize(NsfpAllocation $pool): array
    {
        $total = max(0, (int) $pool->end_number - (int) $pool->start_number + 1);
        $used = max(0, min($total, (int) $pool->next_number - (int) $pool->start_number));
        $remaining = max(0, $total - $used);

        return [
            'id' => $pool->id,
            'branch_id' => $pool->branch_id,
            'branch_name' => $pool->branch?->name,
            'fiscal_year' => (int) $pool->fiscal_year,
            'transaction_code' => $pool->transaction_code,
            'prefix' => $pool->prefix,
            'start_number' => (int) $pool->start_number,
            'end_number' => (int) $pool->end_number,
            'next_number' => (int) $pool->next_number,
            'zero_pad_length' => (int) $pool->zero_pad_length,
            'total_quota' => $total,
            'used_count' => $used,
            'remaining_count' => $remaining,
            'status' => $pool->status,
            'notes' => $pool->notes,
            'created_at' => $pool->created_at?->toIso8601String(),
        ];
    }
}
