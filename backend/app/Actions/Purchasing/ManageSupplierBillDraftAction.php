<?php

declare(strict_types=1);

namespace App\Actions\Purchasing;

use App\Models\Branch;
use App\Models\PurchaseOrder;
use App\Models\PurchaseOrderLine;
use App\Models\Supplier;
use App\Models\SupplierBill;
use App\Models\SupplierBillLine;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\Finance\TransactionCurrencyResolver;
use App\Services\Purchasing\WithholdingTaxResolverService;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\DocumentNumberGenerator;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Handles creation and draft updates of Supplier Bills.
 */
final class ManageSupplierBillDraftAction
{
    public function __construct(
        private readonly DocumentNumberGenerator $numberGenerator,
        private readonly SecurityAuditLogger $auditLogger,
        private readonly SupplierBillReferenceValidator $referenceValidator,
        private readonly TransactionCurrencyResolver $currencyResolver,
        private readonly WithholdingTaxResolverService $withholdingResolver,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, bill: SupplierBill}|array{ok: false, status: int, error: string, message: string}
     */
    public function create(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        array $data,
        ?string $idempotencyKey = null,
        ?string $ipAddress = null,
    ): array {
        $purchaseOrderId = isset($data['purchase_order_id']) && $data['purchase_order_id'] !== ''
            ? (string) $data['purchase_order_id']
            : null;
        $supplierId = (string) $data['supplier_id'];

        return DB::transaction(function () use ($tenant, $branch, $actor, $data, $supplierId, $purchaseOrderId, $idempotencyKey, $ipAddress): array {
            $headerProjectId = isset($data['project_id']) && $data['project_id'] !== '' ? (string) $data['project_id'] : null;
            $refError = $this->referenceValidator->validateReferences(
                tenantId: $tenant->id,
                branchId: $branch->id,
                supplierId: $supplierId,
                effectiveSupplierId: $supplierId,
                purchaseOrderId: $purchaseOrderId,
                validatePo: $purchaseOrderId !== null,
                lines: is_array($data['lines'] ?? null) ? $data['lines'] : null,
                headerProjectId: $headerProjectId,
            );
            if ($refError !== null) {
                return $refError;
            }

            $linkedPo = $purchaseOrderId !== null
                ? PurchaseOrder::query()->where('tenant_id', $tenant->id)->find($purchaseOrderId)
                : null;
            if ($headerProjectId === null && $linkedPo instanceof PurchaseOrder && $linkedPo->project_id !== null) {
                $headerProjectId = (string) $linkedPo->project_id;
            }
            $requestedCurrency = isset($data['currency_code']) && trim((string) $data['currency_code']) !== ''
                ? strtoupper(trim((string) $data['currency_code']))
                : ($linkedPo?->currency_code ?? 'IDR');
            $overrideRate = isset($data['exchange_rate'])
                ? (float) $data['exchange_rate']
                : ($linkedPo instanceof PurchaseOrder && $requestedCurrency === ($linkedPo->currency_code ?? 'IDR') && $requestedCurrency !== 'IDR'
                    ? (float) $linkedPo->exchange_rate
                    : null);

            $resolvedCurrency = $this->currencyResolver->resolve(
                tenantId: $tenant->id,
                currencyCode: $requestedCurrency,
                transactionDate: now($branch->timezone ?: $tenant->default_timezone)->toDateString(),
                overrideRate: $overrideRate,
            );
            if (! $resolvedCurrency['ok']) {
                return $resolvedCurrency;
            }

            $bill = SupplierBill::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'branch_id' => $branch->id,
                'purchase_order_id' => $purchaseOrderId,
                'supplier_id' => $supplierId,
                'bill_number' => $this->numberGenerator->next($tenant->id, 'supplier_bills', 'bill_number', 'BILL'),
                'vendor_invoice_no' => $this->normalizeOptionalString($data['vendor_invoice_no'] ?? null),
                'tax_invoice_no' => $this->normalizeOptionalString($data['tax_invoice_no'] ?? null),
                'is_vat_creditable' => array_key_exists('is_vat_creditable', $data) ? (bool) $data['is_vat_creditable'] : true,
                'attachment_key' => $this->normalizeOptionalString($data['attachment_key'] ?? null),
                'notes' => $this->normalizeOptionalString($data['notes'] ?? null),
                'status' => 'DRAFT',
                'total_amount' => '0.0000',
                'currency_code' => $resolvedCurrency['currency_code'],
                'exchange_rate' => number_format($resolvedCurrency['exchange_rate'], 6, '.', ''),
                'foreign_amount' => '0.0000',
                'base_amount' => '0.0000',
                'paid_amount' => '0.0000',
                'due_date' => $data['due_date'],
                'cost_center_id' => isset($data['cost_center_id']) && $data['cost_center_id'] !== '' ? (string) $data['cost_center_id'] : null,
                'department_id' => isset($data['department_id']) && $data['department_id'] !== '' ? (string) $data['department_id'] : null,
                'project_id' => $headerProjectId,
                'idempotency_key' => $idempotencyKey && Uuid::isValid($idempotencyKey) ? $idempotencyKey : null,
                'created_by' => $actor->id,
                'is_sample_data' => false,
            ]);

            $total = $this->replaceLines($tenant->id, $bill->id, $data['lines']);
            $subtotal = $this->calculateLinesSubtotal($data['lines']);
            /** @var Supplier $supplierModel */
            $supplierModel = Supplier::query()->where('tenant_id', $tenant->id)->findOrFail($supplierId);
            $pph = $this->withholdingResolver->resolve($tenant->id, $supplierModel, $data, $subtotal);
            if (! $pph['ok']) {
                return $pph;
            }
            if ($pph['withheld_amount'] > ($total + 0.0001)) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'PPH_EXCEEDS_BILL_TOTAL',
                    'message' => 'Withholding tax amount cannot exceed bill total amount.',
                ];
            }
            $netPayable = max(0.0, round($total - $pph['withheld_amount'], 4));
            $baseTotal = round($total * $resolvedCurrency['exchange_rate'], 4);
            $bill->forceFill([
                'total_amount' => number_format($total, 4, '.', ''),
                'foreign_amount' => number_format($total, 4, '.', ''),
                'base_amount' => number_format($baseTotal, 4, '.', ''),
                'pph_tax_mapping_id' => $pph['tax_mapping_id'],
                'pph_tax_category' => $pph['tax_category'],
                'pph_tax_object_code' => $pph['tax_object_code'],
                'pph_tax_rate' => $pph['tax_rate'] !== null ? number_format($pph['tax_rate'], 4, '.', '') : null,
                'pph_dpp_amount' => number_format($pph['dpp_amount'], 4, '.', ''),
                'pph_withheld_amount' => number_format($pph['withheld_amount'], 4, '.', ''),
                'net_payable_amount' => number_format($netPayable, 4, '.', ''),
                'pph_certificate_number' => $this->normalizeOptionalString($data['pph_certificate_number'] ?? null),
                'pph_certificate_date' => isset($data['pph_certificate_date']) && $data['pph_certificate_date'] !== '' ? (string) $data['pph_certificate_date'] : null,
            ])->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branch->id,
                actorId: $actor->id,
                eventType: 'SUPPLIER_BILL_DRAFT_CREATED',
                targetType: 'supplier_bill',
                targetId: $bill->id,
                auditMetadata: ['bill_number' => $bill->bill_number, 'total_amount' => $total],
                ipAddress: $ipAddress,
            );

            return ['ok' => true, 'bill' => $bill->load(['branch', 'supplier', 'purchaseOrder', 'creator', 'lines'])];
        });
    }

    /**
     * Updates metadata and/or line items of a DRAFT Supplier Bill.
     *
     * @param  array<string, mixed>  $data
     * @return array{ok: true, bill: SupplierBill}|array{ok: false, status: int, error: string, message: string}
     */
    public function updateDraft(Tenant $tenant, User $actor, SupplierBill $bill, array $data, ?string $ipAddress = null): array
    {
        return DB::transaction(function () use ($tenant, $actor, $bill, $data, $ipAddress): array {
            $lockedBill = SupplierBill::query()
                ->where('tenant_id', $tenant->id)
                ->lockForUpdate()
                ->find($bill->id);

            if (! $lockedBill instanceof SupplierBill) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_NOT_FOUND,
                    'error' => 'BILL_NOT_FOUND',
                    'message' => 'Supplier bill not found.',
                ];
            }

            if ($lockedBill->status !== 'DRAFT') {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'BILL_NOT_EDITABLE',
                    'message' => 'Only DRAFT supplier bills can be modified.',
                ];
            }

            $supplierIdToCheck = array_key_exists('supplier_id', $data) ? (string) $data['supplier_id'] : null;
            $effectiveSupplierId = $supplierIdToCheck ?? (string) $lockedBill->supplier_id;
            $poKeyProvided = array_key_exists('purchase_order_id', $data);
            $effectivePoId = $poKeyProvided
                ? ($data['purchase_order_id'] !== null && $data['purchase_order_id'] !== '' ? (string) $data['purchase_order_id'] : null)
                : $lockedBill->purchase_order_id;
            $poChanged = $poKeyProvided && $effectivePoId !== $lockedBill->purchase_order_id;
            $linesToCheck = isset($data['lines']) && is_array($data['lines']) ? $data['lines'] : null;

            $headerProjectToCheck = array_key_exists('project_id', $data)
                ? ($data['project_id'] !== null && $data['project_id'] !== '' ? (string) $data['project_id'] : null)
                : null;
            $refError = $this->referenceValidator->validateReferences(
                tenantId: $tenant->id,
                branchId: $lockedBill->branch_id,
                supplierId: $supplierIdToCheck,
                effectiveSupplierId: $effectiveSupplierId,
                purchaseOrderId: $effectivePoId,
                validatePo: $effectivePoId !== null,
                lines: $linesToCheck,
                headerProjectId: $headerProjectToCheck,
            );
            if ($refError !== null) {
                return $refError;
            }

            $updates = [];
            if (array_key_exists('supplier_id', $data)) {
                $updates['supplier_id'] = $data['supplier_id'];
            }
            if ($poKeyProvided) {
                $updates['purchase_order_id'] = $effectivePoId;
            }
            if (array_key_exists('vendor_invoice_no', $data)) {
                $updates['vendor_invoice_no'] = $this->normalizeOptionalString($data['vendor_invoice_no']);
            }
            if (array_key_exists('tax_invoice_no', $data)) {
                $updates['tax_invoice_no'] = $this->normalizeOptionalString($data['tax_invoice_no']);
            }
            if (array_key_exists('is_vat_creditable', $data)) {
                $updates['is_vat_creditable'] = (bool) $data['is_vat_creditable'];
            }
            if (array_key_exists('attachment_key', $data)) {
                $updates['attachment_key'] = $this->normalizeOptionalString($data['attachment_key']);
            }
            if (array_key_exists('due_date', $data)) {
                $updates['due_date'] = $data['due_date'];
            }
            if (array_key_exists('notes', $data)) {
                $updates['notes'] = $this->normalizeOptionalString($data['notes']);
            }
            foreach (['cost_center_id', 'department_id', 'project_id'] as $dimCol) {
                if (array_key_exists($dimCol, $data)) {
                    $updates[$dimCol] = $data[$dimCol] !== null && $data[$dimCol] !== '' ? (string) $data[$dimCol] : null;
                }
            }
            if ($linesToCheck !== null) {
                $total = $this->replaceLines($tenant->id, $lockedBill->id, $linesToCheck);
                $updates['total_amount'] = number_format($total, 4, '.', '');
                $rate = (float) ($lockedBill->exchange_rate ?: 1.0);
                $updates['foreign_amount'] = number_format($total, 4, '.', '');
                $updates['base_amount'] = number_format(round($total * $rate, 4), 4, '.', '');
            } elseif ($poChanged) {
                SupplierBillLine::query()
                    ->where('tenant_id', $tenant->id)
                    ->where('supplier_bill_id', $lockedBill->id)
                    ->whereNotNull('purchase_order_line_id')
                    ->update(['purchase_order_line_id' => null]);
            }

            $pphKeysTouched = array_key_exists('pph_tax_mapping_id', $data)
                || array_key_exists('pph_tax_category', $data)
                || array_key_exists('pph_tax_rate', $data)
                || array_key_exists('pph_dpp_amount', $data)
                || array_key_exists('pph_withheld_amount', $data)
                || array_key_exists('pph_tax_object_code', $data)
                || $linesToCheck !== null;

            if ($pphKeysTouched) {
                $lockedBill->loadMissing('lines');
                $defaultDpp = $linesToCheck !== null
                    ? $this->calculateLinesSubtotal($linesToCheck)
                    : round((float) $lockedBill->lines->sum(static fn (SupplierBillLine $l): float => (float) $l->qty * (float) $l->unit_price), 4);
                $effectiveTotal = isset($updates['total_amount']) ? (float) $updates['total_amount'] : (float) $lockedBill->total_amount;
                $mergedInput = [
                    'pph_tax_mapping_id' => array_key_exists('pph_tax_mapping_id', $data) ? $data['pph_tax_mapping_id'] : $lockedBill->pph_tax_mapping_id,
                    'pph_tax_category' => array_key_exists('pph_tax_category', $data) ? $data['pph_tax_category'] : $lockedBill->pph_tax_category,
                    'pph_tax_object_code' => array_key_exists('pph_tax_object_code', $data) ? $data['pph_tax_object_code'] : $lockedBill->pph_tax_object_code,
                    'pph_tax_rate' => array_key_exists('pph_tax_rate', $data) ? $data['pph_tax_rate'] : $lockedBill->pph_tax_rate,
                    'pph_dpp_amount' => array_key_exists('pph_dpp_amount', $data) ? $data['pph_dpp_amount'] : null,
                    'pph_withheld_amount' => array_key_exists('pph_withheld_amount', $data) ? $data['pph_withheld_amount'] : null,
                ];
                /** @var Supplier $supplierModel */
                $supplierModel = Supplier::query()->where('tenant_id', $tenant->id)->findOrFail($effectiveSupplierId);
                $pph = $this->withholdingResolver->resolve($tenant->id, $supplierModel, $mergedInput, $defaultDpp);
                if (! $pph['ok']) {
                    return $pph;
                }
                if ($pph['withheld_amount'] > ($effectiveTotal + 0.0001)) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                        'error' => 'PPH_EXCEEDS_BILL_TOTAL',
                        'message' => 'Withholding tax amount cannot exceed bill total amount.',
                    ];
                }
                $updates['pph_tax_mapping_id'] = $pph['tax_mapping_id'];
                $updates['pph_tax_category'] = $pph['tax_category'];
                $updates['pph_tax_object_code'] = $pph['tax_object_code'];
                $updates['pph_tax_rate'] = $pph['tax_rate'] !== null ? number_format($pph['tax_rate'], 4, '.', '') : null;
                $updates['pph_dpp_amount'] = number_format($pph['dpp_amount'], 4, '.', '');
                $updates['pph_withheld_amount'] = number_format($pph['withheld_amount'], 4, '.', '');
                $updates['net_payable_amount'] = number_format(max(0.0, round($effectiveTotal - $pph['withheld_amount'], 4)), 4, '.', '');
            }
            if (array_key_exists('pph_certificate_number', $data)) {
                $updates['pph_certificate_number'] = $this->normalizeOptionalString($data['pph_certificate_number']);
            }
            if (array_key_exists('pph_certificate_date', $data)) {
                $updates['pph_certificate_date'] = $data['pph_certificate_date'] !== null && $data['pph_certificate_date'] !== ''
                    ? (string) $data['pph_certificate_date']
                    : null;
            }

            if ($updates !== []) {
                $lockedBill->forceFill($updates)->save();
            }

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $lockedBill->branch_id,
                actorId: $actor->id,
                eventType: 'SUPPLIER_BILL_DRAFT_UPDATED',
                targetType: 'supplier_bill',
                targetId: $lockedBill->id,
                auditMetadata: ['bill_number' => $lockedBill->bill_number],
                ipAddress: $ipAddress,
            );

            return ['ok' => true, 'bill' => $lockedBill->fresh(['branch', 'supplier', 'purchaseOrder', 'creator', 'lines'])];
        });
    }

    /**
     * @param  array<int, array<string, mixed>>  $lines
     */
    private function replaceLines(string $tenantId, string $billId, array $lines): float
    {
        SupplierBillLine::query()
            ->where('tenant_id', $tenantId)
            ->where('supplier_bill_id', $billId)
            ->delete();

        $poLineIds = array_values(array_unique(array_filter(array_map(
            static fn (array $l): ?string => ! empty($l['purchase_order_line_id']) ? (string) $l['purchase_order_line_id'] : null,
            $lines,
        ))));
        $poLinesById = $poLineIds === []
            ? collect()
            : PurchaseOrderLine::query()
                ->where('tenant_id', $tenantId)
                ->whereIn('id', $poLineIds)
                ->get()
                ->keyBy('id');

        $total = 0.0;
        foreach ($lines as $line) {
            $qty = round((float) $line['qty'], 4);
            $price = round((float) $line['unit_price'], 4);
            $taxRate = (float) ($line['tax_rate'] ?? 0.11);
            $lineTotal = round($qty * $price * (1 + $taxRate), 4);
            $total += $lineTotal;

            $poLineId = $line['purchase_order_line_id'] ?? null;
            /** @var ?PurchaseOrderLine $linkedPoLine */
            $linkedPoLine = $poLineId !== null ? $poLinesById->get((string) $poLineId) : null;

            $rawCat = isset($line['line_category']) && trim((string) $line['line_category']) !== ''
                ? strtoupper(trim((string) $line['line_category']))
                : ($linkedPoLine?->line_category ?? 'INVENTORY');
            $explicitCapex = array_key_exists('is_asset_capex', $line) ? (bool) $line['is_asset_capex'] : (bool) ($linkedPoLine?->is_asset_capex ?? false);
            $isCapex = $explicitCapex || $rawCat === 'ASSET_CAPEX';
            $lineCategory = $isCapex ? 'ASSET_CAPEX' : (in_array($rawCat, ['INVENTORY', 'EXPENSE', 'ASSET_CAPEX'], true) ? $rawCat : 'INVENTORY');
            $capexCoa = $isCapex
                ? (isset($line['capex_asset_coa_code']) && trim((string) $line['capex_asset_coa_code']) !== ''
                    ? strtoupper(trim((string) $line['capex_asset_coa_code']))
                    : ($linkedPoLine?->capex_asset_coa_code ?: SystemCoaCatalog::FIXED_ASSET))
                : null;
            $lineProjectId = isset($line['project_id']) && $line['project_id'] !== ''
                ? (string) $line['project_id']
                : ($linkedPoLine?->project_id ? (string) $linkedPoLine->project_id : null);

            SupplierBillLine::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenantId,
                'supplier_bill_id' => $billId,
                'purchase_order_line_id' => $poLineId,
                'product_id' => $line['product_id'] ?? ($linkedPoLine?->product_id ?? null),
                'project_id' => $lineProjectId,
                'line_category' => $lineCategory,
                'is_asset_capex' => $isCapex,
                'capex_asset_coa_code' => $capexCoa,
                'description' => trim((string) $line['description']),
                'qty' => number_format($qty, 4, '.', ''),
                'unit_price' => number_format($price, 4, '.', ''),
                'tax_rate' => number_format($taxRate, 4, '.', ''),
                'line_total' => number_format($lineTotal, 4, '.', ''),
                'is_sample_data' => false,
            ]);
        }

        return round($total, 4);
    }

    /**
     * @param  array<int, array<string, mixed>>  $lines
     */
    private function calculateLinesSubtotal(array $lines): float
    {
        $subtotal = 0.0;
        foreach ($lines as $line) {
            $subtotal += round((float) $line['qty'] * (float) $line['unit_price'], 4);
        }

        return round($subtotal, 4);
    }

    private function normalizeOptionalString(mixed $value): ?string
    {
        if ($value === null) {
            return null;
        }

        $trimmed = trim((string) $value);

        return $trimmed === '' ? null : $trimmed;
    }
}
