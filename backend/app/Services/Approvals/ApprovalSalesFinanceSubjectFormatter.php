<?php

declare(strict_types=1);

namespace App\Services\Approvals;

use App\Models\ApprovalItem;
use App\Models\Customer;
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
