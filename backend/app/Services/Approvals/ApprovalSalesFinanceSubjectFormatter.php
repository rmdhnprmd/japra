<?php

declare(strict_types=1);

namespace App\Services\Approvals;

use App\Models\ApprovalItem;
use App\Models\CashBankAccount;
use App\Models\CreditNote;
use App\Models\Customer;
use App\Models\CustomerRefund;
use App\Models\SalesInvoice;
use App\Models\SalesOrder;
use Illuminate\Support\Collection;

/**
 * Formats sales, manual journal, and generic verification metadata for Approval Inbox items.
 */
final class ApprovalSalesFinanceSubjectFormatter
{
    /**
     * @return ?array<string, mixed>
     */
    public function formatSalesOrder(?SalesOrder $so): ?array
    {
        if (! $so instanceof SalesOrder) {
            return null;
        }

        return [
            'kind' => 'SALES_ORDER',
            'so_number' => $so->so_number,
            'status' => $so->status,
            ...$this->serializeCustomerSummary($so->customer),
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
    public function formatManualJournal(ApprovalItem $item, Collection $coaNames): ?array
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
     * @param  Collection<string, CashBankAccount>  $cashBankAccounts
     * @return ?array<string, mixed>
     */
    public function formatArVerification(ApprovalItem $item, ?SalesInvoice $invoice, Collection $cashBankAccounts): ?array
    {
        if (! $invoice instanceof SalesInvoice) {
            return null;
        }

        $payload = is_array($item->action_payload) ? $item->action_payload : [];
        $isVoidOrDraft = in_array($invoice->status, ['DRAFT', 'VOIDED'], true);
        $currentOpenBalance = $isVoidOrDraft
            ? 0.0
            : max(0.0, round((float) $invoice->total_amount - (float) $invoice->paid_amount - (float) $invoice->credited_amount, 4));
        $requestedAmount = isset($payload['amount'])
            ? round((float) $payload['amount'], 4)
            : round((float) $item->amount, 4);
        $willAllocateToAr = min($requestedAmount, $currentOpenBalance);
        $overpaymentAmount = max(0.0, round($requestedAmount - $willAllocateToAr, 4));

        $cashBankAccountId = is_string($payload['cash_bank_account_id'] ?? null) && $payload['cash_bank_account_id'] !== ''
            ? $payload['cash_bank_account_id']
            : null;
        $cashBankAccountName = $cashBankAccountId !== null
            ? $cashBankAccounts->get($cashBankAccountId)?->name
            : null;

        $activeCreditNotes = $invoice->creditNotes
            ->filter(static fn (CreditNote $cn): bool => ! in_array($cn->status, ['VOIDED', 'REJECTED', 'CANCELLED'], true))
            ->values();
        $activeUnpostedCreditNotesTotal = round((float) $activeCreditNotes
            ->filter(static fn (CreditNote $cn): bool => in_array($cn->status, ['DRAFT', 'PENDING_APPROVAL', 'APPROVED'], true))
            ->sum(static fn (CreditNote $cn): float => (float) $cn->total_amount), 4);

        return [
            'kind' => 'AR_VERIFICATION',
            'invoice_id' => $invoice->id,
            'invoice_number' => $invoice->invoice_number,
            'invoice_status' => $invoice->status,
            'so_number' => $invoice->salesOrder?->so_number,
            'due_date' => $invoice->due_date?->toDateString(),
            'notes' => $invoice->notes,
            ...$this->serializeCustomerSummary($invoice->customer),
            'invoice_total_amount' => (float) $invoice->total_amount,
            'paid_amount' => (float) $invoice->paid_amount,
            'credited_amount' => (float) $invoice->credited_amount,
            'current_open_balance' => $currentOpenBalance,
            'requested_amount' => $requestedAmount,
            'will_allocate_to_ar' => $willAllocateToAr,
            'overpayment_amount' => $overpaymentAmount,
            'requires_overpayment_confirmation' => $overpaymentAmount > 0.0001,
            'payment_date' => isset($payload['payment_date']) ? (string) $payload['payment_date'] : null,
            'transfer_reference' => is_string($payload['transfer_reference'] ?? null) && trim($payload['transfer_reference']) !== ''
                ? trim($payload['transfer_reference'])
                : null,
            'cash_bank_account_id' => $cashBankAccountId,
            'cash_bank_account_name' => $cashBankAccountName,
            'active_unposted_credit_notes_total' => $activeUnpostedCreditNotesTotal,
            'credit_notes' => $activeCreditNotes->map(static fn (CreditNote $cn): array => [
                'id' => $cn->id,
                'cn_number' => $cn->cn_number,
                'status' => $cn->status,
                'total_amount' => (float) $cn->total_amount,
            ])->all(),
            'lines' => $invoice->lines->map(static fn ($line): array => [
                'description' => $line->description,
                'qty' => (float) $line->qty,
                'unit_price' => (float) $line->unit_price,
                'tax_rate' => (float) $line->tax_rate,
                'line_total' => (float) $line->line_total,
            ])->values()->all(),
        ];
    }

    /**
     * @param  ?array{gross_credit: float, reserved_credit: float, available_credit: float}  $liveCredit
     * @return ?array<string, mixed>
     */
    public function formatCustomerRefund(ApprovalItem $item, ?CustomerRefund $refund, ?array $liveCredit = null): ?array
    {
        if (! $refund instanceof CustomerRefund) {
            return null;
        }

        return [
            'kind' => 'CUSTOMER_REFUND',
            'refund_id' => $refund->id,
            'refund_number' => $refund->refund_number,
            'refund_status' => $refund->status,
            'customer_id' => $refund->customer_id,
            ...$this->serializeCustomerSummary($refund->customer),
            'branch_id' => $refund->branch_id,
            'branch_name' => $refund->branch?->name,
            'cash_bank_account_id' => $refund->cash_bank_account_id,
            'cash_bank_account_name' => $refund->cashBankAccount?->name,
            'cash_bank_balance' => $refund->cashBankAccount !== null ? (float) $refund->cashBankAccount->balance : null,
            'amount' => (float) $refund->amount,
            'refund_date' => $refund->refund_date?->toDateString(),
            'transfer_reference' => $refund->transfer_reference,
            'reason' => $refund->reason,
            'notes' => $refund->notes,
            'live_gross_credit' => $liveCredit['gross_credit'] ?? 0.0,
            'live_reserved_credit' => $liveCredit['reserved_credit'] ?? 0.0,
            'live_available_credit' => $liveCredit['available_credit'] ?? 0.0,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function formatGenericSubmission(ApprovalItem $item, ?Customer $customer = null): array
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
            ...$this->serializeCustomerSummary($customer),
            'payload_highlights' => $highlights,
        ];
    }

    /**
     * @return array{
     *     customer_code: ?string,
     *     customer_name: ?string,
     *     customer_pic_name: ?string,
     *     customer_avatar_data_url: ?string,
     * }
     */
    private function serializeCustomerSummary(?Customer $customer): array
    {
        return [
            'customer_code' => $customer?->code,
            'customer_name' => $customer?->name,
            'customer_pic_name' => $customer?->pic_name,
            'customer_avatar_data_url' => $customer?->avatar_data_url,
        ];
    }
}
