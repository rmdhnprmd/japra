<?php

declare(strict_types=1);

namespace App\Services\Approvals;

use App\Models\ApprovalItem;
use App\Models\DebitNote;
use App\Models\PurchaseOrder;
use App\Models\PurchaseRequisition;
use App\Models\StockAdjustment;
use App\Models\Supplier;
use App\Models\SupplierBill;
use App\Services\Accounting\ApSodRoutingService;

/**
 * Formats procurement and AP verification metadata for Approval Inbox items.
 */
final class ApprovalProcurementSubjectFormatter
{
    public function __construct(
        private readonly ApSodRoutingService $apRouting,
    ) {}

    /**
     * @return ?array<string, mixed>
     */
    public function formatSupplierBankChange(ApprovalItem $item, ?Supplier $supplier): ?array
    {
        $payload = is_array($item->action_payload) ? $item->action_payload : [];
        if (! $supplier instanceof Supplier && $payload === []) {
            return null;
        }

        $previous = is_array($payload['previous_bank'] ?? null)
            ? $payload['previous_bank']
            : ($supplier instanceof Supplier ? [
                'bank_code' => $supplier->bank_code,
                'bank_account_number' => $supplier->bank_account_number,
                'bank_account_holder' => $supplier->bank_account_holder,
            ] : null);

        $proposed = is_array($payload['proposed_bank'] ?? null)
            ? $payload['proposed_bank']
            : ($supplier instanceof Supplier && is_array($supplier->pending_bank_payload)
                ? $supplier->pending_bank_payload
                : null);

        $previousNormalized = $this->normalizeBankSnapshot($previous);
        $proposedNormalized = $this->normalizeBankSnapshot($proposed);

        return [
            'kind' => 'SUPPLIER_BANK_CHANGE',
            ...$this->serializeSupplierSummary($supplier, $item->subject_reference),
            'previous_bank' => $previousNormalized,
            'proposed_bank' => $proposedNormalized,
            'proposed_bank_missing' => $this->isEmptyBankSnapshot($proposedNormalized),
        ];
    }

    /**
     * @return ?array<string, mixed>
     */
    public function formatPurchaseOrder(?PurchaseOrder $po): ?array
    {
        if (! $po instanceof PurchaseOrder) {
            return null;
        }

        return [
            'kind' => 'PO',
            'po_number' => $po->po_number,
            ...$this->serializeSupplierSummary($po->supplier),
            'expected_delivery_date' => $po->expected_delivery_date?->toDateString(),
            'notes' => $po->notes,
            'lines' => $po->lines->map(static fn ($line): array => [
                'sku' => $line->product?->sku,
                'product_name' => $line->product?->name,
                'uom_name' => $line->uom_name,
                'ordered_qty' => (float) $line->ordered_qty,
                'unit_price' => (float) $line->unit_price,
                'tax_rate' => (float) $line->tax_rate,
                'line_total' => (float) $line->line_total,
            ])->values()->all(),
        ];
    }

    /**
     * @return ?array<string, mixed>
     */
    public function formatSupplierBill(string $tenantId, ApprovalItem $item, ?SupplierBill $bill): ?array
    {
        if (! $bill instanceof SupplierBill) {
            return null;
        }

        $payload = is_array($item->action_payload) ? $item->action_payload : [];
        $sodPath = isset($payload['sod_path'])
            ? (string) $payload['sod_path']
            : $this->apRouting->resolvePath($tenantId, $bill)['path_code'];

        return [
            'kind' => 'SUPPLIER_BILL',
            'bill_number' => $bill->bill_number,
            ...$this->serializeSupplierSummary($bill->supplier),
            'po_number' => $bill->purchaseOrder?->po_number,
            'vendor_invoice_no' => $bill->vendor_invoice_no,
            'tax_invoice_no' => $bill->tax_invoice_no,
            'due_date' => $bill->due_date?->toDateString(),
            'notes' => $bill->notes,
            'sod_path' => $sodPath,
            'three_way_match' => $this->apRouting->evaluateThreeWayMatch($bill),
            'lines' => $this->mapBillLines($bill),
        ];
    }

    /**
     * @return ?array<string, mixed>
     */
    public function formatApSettlement(ApprovalItem $item, ?SupplierBill $bill): ?array
    {
        if (! $bill instanceof SupplierBill) {
            return null;
        }

        $payload = is_array($item->action_payload) ? $item->action_payload : [];
        $requested = isset($payload['amount']) ? (float) $payload['amount'] : (float) $item->amount;
        $billTotal = (float) $bill->total_amount;
        $alreadyPaid = (float) $bill->paid_amount;

        return [
            'kind' => 'AP_SETTLEMENT',
            'bill_number' => $bill->bill_number,
            ...$this->serializeSupplierSummary($bill->supplier),
            'po_number' => $bill->purchaseOrder?->po_number,
            'vendor_invoice_no' => $bill->vendor_invoice_no,
            'due_date' => $bill->due_date?->toDateString(),
            'bill_status' => $bill->status,
            'bill_total_amount' => $billTotal,
            'already_paid_amount' => $alreadyPaid,
            'requested_settlement_amount' => $requested,
            'remaining_after_settlement' => max(0.0, round($billTotal - $alreadyPaid - $requested, 4)),
            'notes' => $bill->notes,
            'lines' => $this->mapBillLines($bill),
        ];
    }

    /** @return ?array<string, mixed> */
    public function formatDebitNote(?DebitNote $dn): ?array
    {
        if (! $dn instanceof DebitNote) {
            return null;
        }

        return [
            'kind' => 'DEBIT_NOTE',
            'dn_number' => $dn->dn_number,
            'return_type' => $dn->return_type,
            'bill_number' => $dn->supplierBill?->bill_number,
            'reason' => $dn->reason,
            ...$this->serializeSupplierSummary($dn->supplier),
        ];
    }

    /** @return ?array<string, mixed> */
    public function formatPurchaseRequisition(?PurchaseRequisition $pr): ?array
    {
        if (! $pr instanceof PurchaseRequisition) {
            return null;
        }

        return [
            'kind' => 'PURCHASE_REQUISITION',
            'pr_number' => $pr->pr_number,
            'priority' => $pr->priority,
            'needed_by_date' => $pr->needed_by_date?->toDateString(),
            'department_or_cost_center' => $pr->department_or_cost_center,
            'justification' => $pr->justification,
            'estimated_total' => (float) $pr->estimated_total,
            'requester_name' => $pr->requester?->full_name,
            'lines' => $pr->lines->map(static fn ($line): array => [
                'sku' => $line->product?->sku,
                'product_name' => $line->product?->name,
                'base_uom' => $line->product?->base_uom,
                'qty_requested' => (float) $line->qty_requested,
                'estimated_unit_price' => (float) $line->estimated_unit_price,
                'estimated_line_total' => (float) $line->estimated_line_total,
            ])->values()->all(),
        ];
    }

    /** @return ?array<string, mixed> */
    public function formatStockAdjustment(?StockAdjustment $adjustment): ?array
    {
        if (! $adjustment instanceof StockAdjustment) {
            return null;
        }

        return [
            'kind' => 'STOCK_ADJUSTMENT',
            'adjustment_number' => $adjustment->adjustment_number,
            'adjustment_date' => $adjustment->adjustment_date?->toDateString(),
            'reason_code' => $adjustment->reason_code,
            'branch_name' => $adjustment->branch?->name,
            'total_value_impact' => (float) $adjustment->total_value_impact,
            'notes' => $adjustment->notes,
            'creator_name' => $adjustment->creator?->full_name,
            'lines' => $adjustment->lines->map(static fn ($line): array => [
                'sku' => $line->product?->sku,
                'product_name' => $line->product?->name,
                'base_uom' => $line->product?->base_uom,
                'qty_delta' => (float) $line->qty_delta,
                'unit_cost' => (float) $line->unit_cost,
                'value_impact' => (float) $line->value_impact,
            ])->values()->all(),
        ];
    }

    /**
     * @param  ?array{bank_code: ?string, bank_account_number: ?string, bank_account_holder: ?string}  $snapshot
     */
    private function isEmptyBankSnapshot(?array $snapshot): bool
    {
        if ($snapshot === null) {
            return true;
        }

        return trim((string) ($snapshot['bank_code'] ?? '')) === ''
            && trim((string) ($snapshot['bank_account_number'] ?? '')) === ''
            && trim((string) ($snapshot['bank_account_holder'] ?? '')) === '';
    }

    /**
     * @param  ?array<string, mixed>  $snapshot
     * @return ?array{bank_code: ?string, bank_account_number: ?string, bank_account_holder: ?string}
     */
    private function normalizeBankSnapshot(?array $snapshot): ?array
    {
        if (! is_array($snapshot)) {
            return null;
        }

        return [
            'bank_code' => isset($snapshot['bank_code']) ? (string) $snapshot['bank_code'] : null,
            'bank_account_number' => isset($snapshot['bank_account_number']) ? (string) $snapshot['bank_account_number'] : null,
            'bank_account_holder' => isset($snapshot['bank_account_holder']) ? (string) $snapshot['bank_account_holder'] : null,
        ];
    }

    /**
     * @return array{
     *     supplier_code: ?string,
     *     supplier_name: ?string,
     *     supplier_pic_name: ?string,
     *     supplier_avatar_data_url: ?string,
     * }
     */
    private function serializeSupplierSummary(?Supplier $supplier, ?string $fallbackCode = null): array
    {
        return [
            'supplier_code' => $supplier?->code ?? $fallbackCode,
            'supplier_name' => $supplier?->name,
            'supplier_pic_name' => $supplier?->pic_name,
            'supplier_avatar_data_url' => $supplier?->avatar_data_url,
        ];
    }

    /**
     * @return list<array{description: string, qty: float, unit_price: float, tax_rate: float, line_total: float}>
     */
    private function mapBillLines(SupplierBill $bill): array
    {
        return $bill->lines->map(static fn ($line): array => [
            'description' => $line->description,
            'qty' => (float) $line->qty,
            'unit_price' => (float) $line->unit_price,
            'tax_rate' => (float) $line->tax_rate,
            'line_total' => (float) $line->line_total,
        ])->values()->all();
    }
}
