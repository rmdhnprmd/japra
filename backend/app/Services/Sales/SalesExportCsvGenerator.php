<?php

declare(strict_types=1);

namespace App\Services\Sales;

use App\Models\Branch;
use App\Services\Shared\CsvExportFormatter;
use Illuminate\Http\Response as HttpResponse;

/**
 * Builds RFC-4180 CSV exports for Sales Core list workspaces (Customers, Quotations,
 * Sales Orders, Sales Invoices, Customer Receipts, and Credit Notes).
 */
final class SalesExportCsvGenerator
{
    public function __construct(
        private readonly CsvExportFormatter $formatter,
    ) {}

    /**
     * @param  list<array<string, mixed>>  $customers
     */
    public function customersResponse(array $customers, ?Branch $branch = null, ?string $suffix = null): HttpResponse
    {
        $rows = [[
            'code',
            'name',
            'pic_name',
            'location_name',
            'contact_email',
            'phone_number',
            'tax_id_npwp',
            'payment_terms_days',
            'credit_limit',
            'open_ar_exposure',
            'available_credit_balance',
        ]];

        foreach ($customers as $c) {
            $rows[] = [
                $this->formatter->sanitizeCell($c['code'] ?? ''),
                $this->formatter->sanitizeCell($c['name'] ?? ''),
                $this->formatter->sanitizeCell($c['pic_name'] ?? ''),
                $this->formatter->sanitizeCell($c['location_name'] ?? ''),
                $this->formatter->sanitizeCell($c['contact_email'] ?? ''),
                $this->formatter->sanitizeCell($c['phone_number'] ?? ''),
                $this->formatter->sanitizeCell($c['tax_id_npwp'] ?? ''),
                $this->formatter->sanitizeCell((string) ($c['payment_terms_days'] ?? 0)),
                $this->formatter->formatAmount((float) ($c['credit_limit'] ?? 0)),
                $this->formatter->formatAmount((float) ($c['open_ar_exposure'] ?? 0)),
                $this->formatter->formatAmount((float) ($c['available_credit_balance'] ?? 0)),
            ];
        }

        return $this->formatter->csvResponse(
            $this->formatter->encodeRows($rows),
            $this->formatter->buildFilename('customers', $branch, $suffix),
        );
    }

    /**
     * @param  list<array<string, mixed>>  $quotations
     */
    public function quotationsResponse(array $quotations, ?Branch $branch = null, ?string $suffix = null): HttpResponse
    {
        $rows = [[
            'quotation_number',
            'branch_name',
            'customer_name',
            'customer_code',
            'status',
            'valid_until',
            'total_amount',
            'converted_so_number',
            'created_by',
            'created_at',
        ]];

        foreach ($quotations as $sq) {
            $rows[] = [
                $this->formatter->sanitizeCell($sq['quotation_number'] ?? ''),
                $this->formatter->sanitizeCell($sq['branch_name'] ?? ''),
                $this->formatter->sanitizeCell($sq['customer_name'] ?? ''),
                $this->formatter->sanitizeCell($sq['customer_code'] ?? ''),
                $this->formatter->sanitizeCell($sq['status'] ?? ''),
                $this->formatter->sanitizeCell($sq['valid_until'] ?? ''),
                $this->formatter->formatAmount((float) ($sq['total_amount'] ?? 0)),
                $this->formatter->sanitizeCell($sq['converted_so_number'] ?? ''),
                $this->formatter->sanitizeCell($sq['created_by_name'] ?? ''),
                $this->formatter->sanitizeCell($sq['created_at'] ?? ''),
            ];
        }

        return $this->formatter->csvResponse(
            $this->formatter->encodeRows($rows),
            $this->formatter->buildFilename('sales-quotations', $branch, $suffix),
        );
    }

    /**
     * @param  list<array<string, mixed>>  $orders
     */
    public function ordersResponse(array $orders, ?Branch $branch = null, ?string $suffix = null): HttpResponse
    {
        $rows = [[
            'so_number',
            'branch_name',
            'customer_name',
            'customer_code',
            'status',
            'payment_terms_type',
            'discount_amount',
            'total_amount',
            'quotation_number',
            'created_by',
            'approved_by',
            'created_at',
        ]];

        foreach ($orders as $so) {
            $rows[] = [
                $this->formatter->sanitizeCell($so['so_number'] ?? ''),
                $this->formatter->sanitizeCell($so['branch_name'] ?? ''),
                $this->formatter->sanitizeCell($so['customer_name'] ?? ''),
                $this->formatter->sanitizeCell($so['customer_code'] ?? ''),
                $this->formatter->sanitizeCell($so['status'] ?? ''),
                $this->formatter->sanitizeCell($so['payment_terms_type'] ?? ''),
                $this->formatter->formatAmount((float) ($so['discount_amount'] ?? 0)),
                $this->formatter->formatAmount((float) ($so['total_amount'] ?? 0)),
                $this->formatter->sanitizeCell($so['quotation_number'] ?? ''),
                $this->formatter->sanitizeCell($so['created_by_name'] ?? ''),
                $this->formatter->sanitizeCell($so['approved_by_name'] ?? ''),
                $this->formatter->sanitizeCell($so['created_at'] ?? ''),
            ];
        }

        return $this->formatter->csvResponse(
            $this->formatter->encodeRows($rows),
            $this->formatter->buildFilename('sales-orders', $branch, $suffix),
        );
    }

    /**
     * @param  list<array<string, mixed>>  $invoices
     */
    public function invoicesResponse(array $invoices, ?Branch $branch = null, ?string $suffix = null): HttpResponse
    {
        $rows = [[
            'invoice_number',
            'branch_name',
            'customer_name',
            'customer_code',
            'so_number',
            'tax_invoice_no',
            'status',
            'due_date',
            'total_amount',
            'paid_amount',
            'credited_amount',
            'remaining_balance',
            'created_by',
            'ar_verified_by',
        ]];

        foreach ($invoices as $inv) {
            $rows[] = [
                $this->formatter->sanitizeCell($inv['invoice_number'] ?? ''),
                $this->formatter->sanitizeCell($inv['branch_name'] ?? ''),
                $this->formatter->sanitizeCell($inv['customer_name'] ?? ''),
                $this->formatter->sanitizeCell($inv['customer_code'] ?? ''),
                $this->formatter->sanitizeCell($inv['so_number'] ?? ''),
                $this->formatter->sanitizeCell($inv['tax_invoice_no'] ?? ''),
                $this->formatter->sanitizeCell($inv['status'] ?? ''),
                $this->formatter->sanitizeCell($inv['due_date'] ?? ''),
                $this->formatter->formatAmount((float) ($inv['total_amount'] ?? 0)),
                $this->formatter->formatAmount((float) ($inv['paid_amount'] ?? 0)),
                $this->formatter->formatAmount((float) ($inv['credited_amount'] ?? 0)),
                $this->formatter->formatAmount((float) ($inv['remaining_balance'] ?? 0)),
                $this->formatter->sanitizeCell($inv['created_by_name'] ?? ''),
                $this->formatter->sanitizeCell($inv['ar_verified_by_name'] ?? ''),
            ];
        }

        return $this->formatter->csvResponse(
            $this->formatter->encodeRows($rows),
            $this->formatter->buildFilename('sales-invoices', $branch, $suffix),
        );
    }

    /**
     * @param  list<array<string, mixed>>  $receipts
     */
    public function receiptsResponse(array $receipts, ?Branch $branch = null, ?string $suffix = null): HttpResponse
    {
        $rows = [[
            'receipt_number',
            'receipt_type',
            'branch_name',
            'customer_name',
            'customer_code',
            'payment_date',
            'cash_bank_account',
            'transfer_reference',
            'received_amount',
            'allocated_amount',
            'refunded_amount',
            'unallocated_amount',
            'status',
            'verified_by',
        ]];

        foreach ($receipts as $r) {
            $rows[] = [
                $this->formatter->sanitizeCell($r['receipt_number'] ?? ''),
                $this->formatter->sanitizeCell($r['receipt_type'] ?? ''),
                $this->formatter->sanitizeCell($r['branch_name'] ?? ''),
                $this->formatter->sanitizeCell($r['customer_name'] ?? ''),
                $this->formatter->sanitizeCell($r['customer_code'] ?? ''),
                $this->formatter->sanitizeCell($r['payment_date'] ?? ''),
                $this->formatter->sanitizeCell($r['cash_bank_account_name'] ?? ''),
                $this->formatter->sanitizeCell($r['transfer_reference'] ?? ''),
                $this->formatter->formatAmount((float) ($r['received_amount'] ?? 0)),
                $this->formatter->formatAmount((float) ($r['allocated_amount'] ?? 0)),
                $this->formatter->formatAmount((float) ($r['refunded_amount'] ?? 0)),
                $this->formatter->formatAmount((float) ($r['unallocated_amount'] ?? 0)),
                $this->formatter->sanitizeCell($r['status'] ?? ''),
                $this->formatter->sanitizeCell($r['verified_by_name'] ?? ''),
            ];
        }

        return $this->formatter->csvResponse(
            $this->formatter->encodeRows($rows),
            $this->formatter->buildFilename('customer-receipts', $branch, $suffix),
        );
    }

    /**
     * @param  list<array<string, mixed>>  $creditNotes
     */
    public function creditNotesResponse(array $creditNotes, ?Branch $branch = null, ?string $suffix = null): HttpResponse
    {
        $rows = [[
            'cn_number',
            'branch_name',
            'customer_name',
            'customer_code',
            'invoice_number',
            'status',
            'total_amount',
            'ar_credited_amount',
            'credit_liability_amount',
            'reason',
            'created_by',
            'posted_by',
            'created_at',
        ]];

        foreach ($creditNotes as $cn) {
            $rows[] = [
                $this->formatter->sanitizeCell($cn['cn_number'] ?? ''),
                $this->formatter->sanitizeCell($cn['branch_name'] ?? ''),
                $this->formatter->sanitizeCell($cn['customer_name'] ?? ''),
                $this->formatter->sanitizeCell($cn['customer_code'] ?? ''),
                $this->formatter->sanitizeCell($cn['invoice_number'] ?? ''),
                $this->formatter->sanitizeCell($cn['status'] ?? ''),
                $this->formatter->formatAmount((float) ($cn['total_amount'] ?? 0)),
                $this->formatter->formatAmount((float) ($cn['ar_credited_amount'] ?? 0)),
                $this->formatter->formatAmount((float) ($cn['credit_liability_amount'] ?? 0)),
                $this->formatter->sanitizeCell($cn['reason'] ?? ''),
                $this->formatter->sanitizeCell($cn['created_by_name'] ?? ''),
                $this->formatter->sanitizeCell($cn['posted_by_name'] ?? ''),
                $this->formatter->sanitizeCell($cn['created_at'] ?? ''),
            ];
        }

        return $this->formatter->csvResponse(
            $this->formatter->encodeRows($rows),
            $this->formatter->buildFilename('credit-notes', $branch, $suffix),
        );
    }
}
