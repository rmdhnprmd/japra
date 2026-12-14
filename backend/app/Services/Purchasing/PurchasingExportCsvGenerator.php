<?php

declare(strict_types=1);

namespace App\Services\Purchasing;

use App\Models\Branch;
use App\Services\Shared\CsvExportFormatter;
use Illuminate\Http\Response as HttpResponse;

/**
 * Builds RFC-4180 CSV exports for Purchasing list workspaces (Suppliers, Purchase Orders,
 * Goods Received Notes, and Supplier Bills).
 */
final class PurchasingExportCsvGenerator
{
    public function __construct(
        private readonly CsvExportFormatter $formatter,
    ) {}

    /**
     * @param  list<array<string, mixed>>  $suppliers
     */
    public function suppliersResponse(array $suppliers, ?Branch $branch = null, ?string $suffix = null): HttpResponse
    {
        $rows = [[
            'code',
            'name',
            'pic_name',
            'contact_email',
            'phone_number',
            'tax_id_npwp',
            'payment_terms_days',
            'bank_code',
            'bank_account_number',
            'status',
        ]];

        foreach ($suppliers as $s) {
            $status = ! empty($s['deleted_at'])
                ? 'DELETED'
                : (($s['bank_change_status'] ?? null) === 'PENDING_APPROVAL' ? 'BANK_CHANGE_PENDING' : 'ACTIVE');

            $rows[] = [
                $this->formatter->sanitizeCell($s['code'] ?? ''),
                $this->formatter->sanitizeCell($s['name'] ?? ''),
                $this->formatter->sanitizeCell($s['pic_name'] ?? ''),
                $this->formatter->sanitizeCell($s['contact_email'] ?? ''),
                $this->formatter->sanitizeCell($s['phone_number'] ?? ''),
                $this->formatter->sanitizeCell($s['tax_id_npwp'] ?? ''),
                $this->formatter->sanitizeCell((string) ($s['payment_terms_days'] ?? 0)),
                $this->formatter->sanitizeCell($s['bank_code'] ?? ''),
                $this->formatter->sanitizeCell($s['bank_account_number'] ?? ''),
                $this->formatter->sanitizeCell($status),
            ];
        }

        return $this->formatter->csvResponse(
            $this->formatter->encodeRows($rows),
            $this->formatter->buildFilename('suppliers', $branch, $suffix),
        );
    }

    /**
     * @param  list<array<string, mixed>>  $orders
     */
    public function ordersResponse(array $orders, ?Branch $branch = null, ?string $suffix = null): HttpResponse
    {
        $rows = [[
            'po_number',
            'branch_name',
            'supplier_name',
            'supplier_code',
            'status',
            'expected_delivery_date',
            'total_amount',
            'created_by',
            'approved_by',
            'created_at',
        ]];

        foreach ($orders as $po) {
            $rows[] = [
                $this->formatter->sanitizeCell($po['po_number'] ?? ''),
                $this->formatter->sanitizeCell($po['branch_name'] ?? ''),
                $this->formatter->sanitizeCell($po['supplier_name'] ?? ''),
                $this->formatter->sanitizeCell($po['supplier_code'] ?? ''),
                $this->formatter->sanitizeCell($po['status'] ?? ''),
                $this->formatter->sanitizeCell($po['expected_delivery_date'] ?? ''),
                $this->formatter->formatAmount((float) ($po['total_amount'] ?? 0)),
                $this->formatter->sanitizeCell($po['created_by_name'] ?? ''),
                $this->formatter->sanitizeCell($po['approved_by_name'] ?? ''),
                $this->formatter->sanitizeCell($po['created_at'] ?? ''),
            ];
        }

        return $this->formatter->csvResponse(
            $this->formatter->encodeRows($rows),
            $this->formatter->buildFilename('purchase-orders', $branch, $suffix),
        );
    }

    /**
     * @param  list<array<string, mixed>>  $grns
     */
    public function grnsResponse(array $grns, ?Branch $branch = null, ?string $suffix = null): HttpResponse
    {
        $rows = [[
            'grn_number',
            'po_number',
            'branch_name',
            'supplier_name',
            'vendor_delivery_no',
            'status',
            'received_qty',
            'damaged_qty',
            'total_value',
            'received_by',
            'received_at',
        ]];

        foreach ($grns as $grn) {
            $lines = is_array($grn['lines'] ?? null) ? $grn['lines'] : [];
            $receivedQty = 0.0;
            $damagedQty = 0.0;
            $totalValue = 0.0;
            foreach ($lines as $line) {
                $receivedQty += (float) ($line['received_qty'] ?? 0);
                $damagedQty += (float) ($line['damaged_qty'] ?? 0);
                $totalValue += (float) ($line['line_total'] ?? 0);
            }

            $rows[] = [
                $this->formatter->sanitizeCell($grn['grn_number'] ?? ''),
                $this->formatter->sanitizeCell($grn['po_number'] ?? ''),
                $this->formatter->sanitizeCell($grn['branch_name'] ?? ''),
                $this->formatter->sanitizeCell($grn['supplier_name'] ?? ''),
                $this->formatter->sanitizeCell($grn['vendor_delivery_no'] ?? ''),
                $this->formatter->sanitizeCell($grn['status'] ?? ''),
                $this->formatter->sanitizeCell((string) $receivedQty),
                $this->formatter->sanitizeCell((string) $damagedQty),
                $this->formatter->formatAmount($totalValue),
                $this->formatter->sanitizeCell($grn['received_by_name'] ?? ''),
                $this->formatter->sanitizeCell($grn['received_at'] ?? ''),
            ];
        }

        return $this->formatter->csvResponse(
            $this->formatter->encodeRows($rows),
            $this->formatter->buildFilename('goods-received-notes', $branch, $suffix),
        );
    }

    /**
     * @param  list<array<string, mixed>>  $bills
     */
    public function billsResponse(array $bills, ?Branch $branch = null, ?string $suffix = null): HttpResponse
    {
        $rows = [[
            'bill_number',
            'po_number',
            'branch_name',
            'supplier_name',
            'vendor_invoice_no',
            'tax_invoice_no',
            'status',
            'due_date',
            'total_amount',
            'paid_amount',
            'created_by',
            'created_at',
        ]];

        foreach ($bills as $b) {
            $rows[] = [
                $this->formatter->sanitizeCell($b['bill_number'] ?? ''),
                $this->formatter->sanitizeCell($b['po_number'] ?? ''),
                $this->formatter->sanitizeCell($b['branch_name'] ?? ''),
                $this->formatter->sanitizeCell($b['supplier_name'] ?? ''),
                $this->formatter->sanitizeCell($b['vendor_invoice_no'] ?? ''),
                $this->formatter->sanitizeCell($b['tax_invoice_no'] ?? ''),
                $this->formatter->sanitizeCell($b['status'] ?? ''),
                $this->formatter->sanitizeCell($b['due_date'] ?? ''),
                $this->formatter->formatAmount((float) ($b['total_amount'] ?? 0)),
                $this->formatter->formatAmount((float) ($b['paid_amount'] ?? 0)),
                $this->formatter->sanitizeCell($b['created_by_name'] ?? ''),
                $this->formatter->sanitizeCell($b['created_at'] ?? ''),
            ];
        }

        return $this->formatter->csvResponse(
            $this->formatter->encodeRows($rows),
            $this->formatter->buildFilename('supplier-bills', $branch, $suffix),
        );
    }

    /**
     * @param  list<array<string, mixed>>  $debitNotes
     */
    public function debitNotesResponse(array $debitNotes, ?Branch $branch = null, ?string $suffix = null): HttpResponse
    {
        $rows = [[
            'dn_number',
            'return_type',
            'bill_number',
            'grn_number',
            'branch_name',
            'supplier_name',
            'status',
            'total_amount',
            'ap_debited_amount',
            'supplier_credit_amount',
            'created_by',
            'created_at',
        ]];

        foreach ($debitNotes as $dn) {
            $rows[] = [
                $this->formatter->sanitizeCell($dn['dn_number'] ?? ''),
                $this->formatter->sanitizeCell($dn['return_type'] ?? ''),
                $this->formatter->sanitizeCell($dn['bill_number'] ?? ''),
                $this->formatter->sanitizeCell($dn['grn_number'] ?? ''),
                $this->formatter->sanitizeCell($dn['branch_name'] ?? ''),
                $this->formatter->sanitizeCell($dn['supplier_name'] ?? ''),
                $this->formatter->sanitizeCell($dn['status'] ?? ''),
                $this->formatter->formatAmount((float) ($dn['total_amount'] ?? 0)),
                $this->formatter->formatAmount((float) ($dn['ap_debited_amount'] ?? 0)),
                $this->formatter->formatAmount((float) ($dn['supplier_credit_amount'] ?? 0)),
                $this->formatter->sanitizeCell($dn['created_by_name'] ?? ''),
                $this->formatter->sanitizeCell($dn['created_at'] ?? ''),
            ];
        }

        return $this->formatter->csvResponse(
            $this->formatter->encodeRows($rows),
            $this->formatter->buildFilename('debit-notes', $branch, $suffix),
        );
    }

    /**
     * @param  list<array<string, mixed>>  $payments
     */
    public function apPaymentsResponse(array $payments, ?Branch $branch = null, ?string $suffix = null): HttpResponse
    {
        $rows = [[
            'payment_number',
            'payment_type',
            'payment_date',
            'branch_name',
            'supplier_name',
            'po_number',
            'bill_numbers',
            'cash_bank_account',
            'transfer_reference',
            'paid_amount',
            'allocated_amount',
            'unallocated_amount',
            'paid_by',
        ]];

        foreach ($payments as $p) {
            $billNums = is_array($p['bill_numbers'] ?? null) ? implode(', ', $p['bill_numbers']) : '';
            $rows[] = [
                $this->formatter->sanitizeCell($p['payment_number'] ?? ''),
                $this->formatter->sanitizeCell($p['payment_type'] ?? ''),
                $this->formatter->sanitizeCell($p['payment_date'] ?? ''),
                $this->formatter->sanitizeCell($p['branch_name'] ?? ''),
                $this->formatter->sanitizeCell($p['supplier_name'] ?? ''),
                $this->formatter->sanitizeCell($p['po_number'] ?? ''),
                $this->formatter->sanitizeCell($billNums),
                $this->formatter->sanitizeCell($p['cash_bank_account_name'] ?? ''),
                $this->formatter->sanitizeCell($p['transfer_reference'] ?? ''),
                $this->formatter->formatAmount((float) ($p['paid_amount'] ?? 0)),
                $this->formatter->formatAmount((float) ($p['allocated_amount'] ?? 0)),
                $this->formatter->formatAmount((float) ($p['unallocated_amount'] ?? 0)),
                $this->formatter->sanitizeCell($p['paid_by_name'] ?? ''),
            ];
        }

        return $this->formatter->csvResponse(
            $this->formatter->encodeRows($rows),
            $this->formatter->buildFilename('ap-payments', $branch, $suffix),
        );
    }
}
