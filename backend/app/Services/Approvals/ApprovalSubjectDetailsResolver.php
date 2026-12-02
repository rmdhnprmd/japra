<?php

declare(strict_types=1);

namespace App\Services\Approvals;

use App\Models\ApprovalItem;
use App\Models\ChartOfAccount;
use App\Models\PurchaseOrder;
use App\Models\SalesOrder;
use App\Models\Supplier;
use App\Models\SupplierBill;
use App\Services\Accounting\ApSodRoutingService;
use Illuminate\Support\Collection;

/**
 * Batch-resolves domain verification metadata for Approval Inbox items without N+1 queries.
 */
final class ApprovalSubjectDetailsResolver
{
    public function __construct(
        private readonly ApSodRoutingService $apRouting,
    ) {}

    /**
     * @param  Collection<int, ApprovalItem>  $items
     * @return array<string, ?array<string, mixed>>
     */
    public function resolveMany(string $tenantId, Collection $items): array
    {
        if ($items->isEmpty()) {
            return [];
        }

        $supplierIds = $items
            ->filter(static fn (ApprovalItem $item): bool => strtoupper((string) $item->subject_type) === 'SUPPLIER_BANK_CHANGE' && $item->subject_id !== null)
            ->pluck('subject_id')
            ->unique()
            ->values()
            ->all();

        $poIds = $items
            ->filter(static fn (ApprovalItem $item): bool => in_array(strtoupper((string) $item->subject_type), ['PO', 'PURCHASE_ORDER'], true) && $item->subject_id !== null)
            ->pluck('subject_id')
            ->unique()
            ->values()
            ->all();

        $billIds = $items
            ->filter(static fn (ApprovalItem $item): bool => in_array(strtoupper((string) $item->subject_type), ['SUPPLIER_BILL', 'SUPPLIER_BILL_VERIFY', 'AP_SETTLEMENT'], true) && $item->subject_id !== null)
            ->pluck('subject_id')
            ->unique()
            ->values()
            ->all();

        $soIds = $items
            ->filter(static fn (ApprovalItem $item): bool => in_array(strtoupper((string) $item->subject_type), ['SO', 'SALES_ORDER'], true) && $item->subject_id !== null)
            ->pluck('subject_id')
            ->unique()
            ->values()
            ->all();

        $journalCoaIds = $items
            ->filter(static fn (ApprovalItem $item): bool => strtoupper((string) $item->subject_type) === 'MANUAL_JOURNAL')
            ->flatMap(static fn (ApprovalItem $item): array => is_array($item->action_payload['lines'] ?? null)
                ? array_column($item->action_payload['lines'], 'coa_id')
                : [])
            ->filter(static fn (mixed $id): bool => is_string($id) && $id !== '')
            ->unique()
            ->values()
            ->all();

        /** @var Collection<string, Supplier> $suppliers */
        $suppliers = $supplierIds === []
            ? collect()
            : Supplier::withTrashed()
                ->where('tenant_id', $tenantId)
                ->whereIn('id', $supplierIds)
                ->get()
                ->keyBy('id');

        /** @var Collection<string, PurchaseOrder> $purchaseOrders */
        $purchaseOrders = $poIds === []
            ? collect()
            : PurchaseOrder::query()
                ->with(['supplier:id,code,name', 'lines.product:id,sku,name'])
                ->where('tenant_id', $tenantId)
                ->whereIn('id', $poIds)
                ->get()
                ->keyBy('id');

        /** @var Collection<string, SupplierBill> $bills */
        $bills = $billIds === []
            ? collect()
            : SupplierBill::query()
                ->with(['supplier:id,code,name', 'purchaseOrder:id,po_number', 'lines'])
                ->where('tenant_id', $tenantId)
                ->whereIn('id', $billIds)
                ->get()
                ->keyBy('id');

        /** @var Collection<string, SalesOrder> $salesOrders */
        $salesOrders = $soIds === []
            ? collect()
            : SalesOrder::query()
                ->with(['customer:id,code,name', 'lines.product:id,sku,name'])
                ->where('tenant_id', $tenantId)
                ->whereIn('id', $soIds)
                ->get()
                ->keyBy('id');

        /** @var Collection<string, string> $coaNames */
        $coaNames = $journalCoaIds === []
            ? collect()
            : ChartOfAccount::query()
                ->where('tenant_id', $tenantId)
                ->whereIn('id', $journalCoaIds)
                ->pluck('name', 'id');

        $resolved = [];
        foreach ($items as $item) {
            $type = strtoupper((string) $item->subject_type);
            $subjectId = (string) ($item->subject_id ?? '');

            $details = match (true) {
                $type === 'SUPPLIER_BANK_CHANGE' => $this->formatSupplierBankChange($item, $suppliers->get($subjectId)),
                in_array($type, ['PO', 'PURCHASE_ORDER'], true) => $this->formatPurchaseOrder($purchaseOrders->get($subjectId)),
                in_array($type, ['SUPPLIER_BILL', 'SUPPLIER_BILL_VERIFY'], true) => $this->formatSupplierBill($tenantId, $item, $bills->get($subjectId)),
                $type === 'AP_SETTLEMENT' => $this->formatApSettlement($item, $bills->get($subjectId)),
                in_array($type, ['SO', 'SALES_ORDER'], true) => $this->formatSalesOrder($salesOrders->get($subjectId)),
                $type === 'MANUAL_JOURNAL' => $this->formatManualJournal($item, $coaNames),
                default => null,
            };

            $resolved[$item->id] = $details ?? $this->formatGenericSubmission($item);
        }

        return $resolved;
    }

    /**
     * @return ?array<string, mixed>
     */
    private function formatSupplierBankChange(ApprovalItem $item, ?Supplier $supplier): ?array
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
            'supplier_code' => $supplier?->code ?? $item->subject_reference,
            'supplier_name' => $supplier?->name,
            'previous_bank' => $previousNormalized,
            'proposed_bank' => $proposedNormalized,
            'proposed_bank_missing' => $this->isEmptyBankSnapshot($proposedNormalized),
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
     * @return ?array<string, mixed>
     */
    private function formatPurchaseOrder(?PurchaseOrder $po): ?array
    {
        if (! $po instanceof PurchaseOrder) {
            return null;
        }

        return [
            'kind' => 'PO',
            'po_number' => $po->po_number,
            'supplier_code' => $po->supplier?->code,
            'supplier_name' => $po->supplier?->name,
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
    private function formatSupplierBill(string $tenantId, ApprovalItem $item, ?SupplierBill $bill): ?array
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
            'supplier_name' => $bill->supplier?->name,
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
    private function formatApSettlement(ApprovalItem $item, ?SupplierBill $bill): ?array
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
            'supplier_name' => $bill->supplier?->name,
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

    /**
     * @return ?array<string, mixed>
     */
    private function formatSalesOrder(?SalesOrder $so): ?array
    {
        if (! $so instanceof SalesOrder) {
            return null;
        }

        return [
            'kind' => 'SALES_ORDER',
            'so_number' => $so->so_number,
            'status' => $so->status,
            'customer_code' => $so->customer?->code,
            'customer_name' => $so->customer?->name,
            'payment_terms_type' => $so->payment_terms_type,
            'discount_amount' => (float) $so->discount_amount,
            'has_special_discount' => (bool) $so->has_special_discount,
            'total_amount' => (float) $so->total_amount,
            'notes' => $so->notes,
            'lines' => $so->lines->map(static fn ($line): array => [
                'sku' => $line->product?->sku,
                'product_name' => $line->product?->name,
                'uom_name' => $line->uom_name,
                'ordered_qty' => (float) $line->ordered_qty,
                'unit_price' => (float) $line->unit_price,
                'discount_amount' => (float) $line->discount_amount,
                'tax_rate' => (float) $line->tax_rate,
                'line_total' => (float) $line->line_total,
            ])->values()->all(),
        ];
    }

    /**
     * @param  Collection<string, string>  $coaNames
     * @return ?array<string, mixed>
     */
    private function formatManualJournal(ApprovalItem $item, Collection $coaNames): ?array
    {
        $payload = is_array($item->action_payload) ? $item->action_payload : [];
        $rawLines = $payload['lines'] ?? null;
        if (! is_array($rawLines) || $rawLines === []) {
            return null;
        }

        $totalDebit = 0.0;
        $totalCredit = 0.0;
        $lines = [];

        foreach ($rawLines as $row) {
            if (! is_array($row)) {
                continue;
            }
            $debit = (float) ($row['debit'] ?? 0);
            $credit = (float) ($row['credit'] ?? 0);
            $totalDebit += $debit;
            $totalCredit += $credit;
            $coaId = is_string($row['coa_id'] ?? null) ? $row['coa_id'] : '';
            $lines[] = [
                'coa_code' => (string) ($row['coa_code'] ?? '—'),
                'coa_name' => $coaNames->get($coaId),
                'debit' => $debit,
                'credit' => $credit,
                'memo' => isset($row['memo']) ? (string) $row['memo'] : null,
            ];
        }

        if ($lines === []) {
            return null;
        }

        return [
            'kind' => 'MANUAL_JOURNAL',
            'journal_reference' => $item->subject_reference ?? 'MANUAL-JOURNAL',
            'posting_date' => isset($payload['posting_date']) ? (string) $payload['posting_date'] : null,
            'description' => isset($payload['description']) ? (string) $payload['description'] : $item->subject_summary,
            'total_debit' => round($totalDebit, 4),
            'total_credit' => round($totalCredit, 4),
            'lines' => $lines,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function formatGenericSubmission(ApprovalItem $item): array
    {
        $payload = is_array($item->action_payload) ? $item->action_payload : [];
        $highlights = [];

        foreach ($payload as $key => $value) {
            $normalizedKey = strtolower((string) $key);
            if (
                count($highlights) >= 6
                || ! is_scalar($value)
                || $value === ''
                || str_contains($normalizedKey, 'token')
                || str_contains($normalizedKey, 'secret')
            ) {
                continue;
            }
            $highlights[] = [
                'label' => ucwords(str_replace('_', ' ', (string) $key)),
                'value' => is_bool($value) ? ($value ? 'Yes' : 'No') : (string) $value,
            ];
        }

        return [
            'kind' => 'GENERIC',
            'subject_type' => strtoupper((string) $item->subject_type),
            'subject_reference' => $item->subject_reference,
            'subject_summary' => $item->subject_summary,
            'amount' => (float) $item->amount,
            'payload_highlights' => $highlights,
        ];
    }
}
