<?php

declare(strict_types=1);

namespace App\Services\Sales;

use App\Models\ArCreditApplication;
use App\Models\ArReceipt;
use App\Models\CreditNote;
use App\Models\CustomerRefund;
use App\Models\SalesInvoice;
use Illuminate\Support\Facades\DB;

/**
 * Computes and consumes per-customer, per-branch Customer Overpayment Liability (COA 2115)
 * across AR receipt overpayments, post-paid Credit Note surpluses, and pending refund holds.
 */
final class CustomerCreditPoolService
{
    /**
     * Batch-computes gross, reserved (pending refund), and net available customer credit balances.
     *
     * @param  list<string>  $customerIds
     * @return array<string, array{gross_credit: float, reserved_credit: float, available_credit: float}>
     */
    public function creditBalanceMap(string $tenantId, array $customerIds, ?string $branchId = null): array
    {
        $ids = array_values(array_unique(array_filter(
            $customerIds,
            static fn (mixed $id): bool => is_string($id) && trim($id) !== '',
        )));

        if ($ids === []) {
            return [];
        }

        $receiptCredits = DB::table('ar_receipts')
            ->where('tenant_id', $tenantId)
            ->whereIn('customer_id', $ids)
            ->where('status', 'POSTED')
            ->where('unallocated_amount', '>', 0)
            ->when($branchId !== null, static fn ($q) => $q->where('branch_id', $branchId))
            ->selectRaw('customer_id, COALESCE(SUM(unallocated_amount), 0) as total_credit')
            ->groupBy('customer_id')
            ->pluck('total_credit', 'customer_id');

        $cnCredits = DB::table('credit_notes')
            ->join('sales_invoices', 'sales_invoices.id', '=', 'credit_notes.sales_invoice_id')
            ->where('credit_notes.tenant_id', $tenantId)
            ->whereIn('sales_invoices.customer_id', $ids)
            ->where('credit_notes.status', 'POSTED')
            ->where('credit_notes.credit_liability_remaining', '>', 0)
            ->when($branchId !== null, static fn ($q) => $q->where('credit_notes.branch_id', $branchId))
            ->selectRaw('sales_invoices.customer_id as customer_id, COALESCE(SUM(credit_notes.credit_liability_remaining), 0) as total_credit')
            ->groupBy('sales_invoices.customer_id')
            ->pluck('total_credit', 'customer_id');

        $reservedRefunds = DB::table('customer_refunds')
            ->where('tenant_id', $tenantId)
            ->whereIn('customer_id', $ids)
            ->where('status', 'PENDING_APPROVAL')
            ->when($branchId !== null, static fn ($q) => $q->where('branch_id', $branchId))
            ->selectRaw('customer_id, COALESCE(SUM(amount), 0) as reserved_amount')
            ->groupBy('customer_id')
            ->pluck('reserved_amount', 'customer_id');

        $map = [];
        foreach ($ids as $id) {
            $gross = round((float) ($receiptCredits[$id] ?? 0) + (float) ($cnCredits[$id] ?? 0), 4);
            $reserved = round((float) ($reservedRefunds[$id] ?? 0), 4);
            $available = max(0.0, round($gross - $reserved, 4));

            $map[$id] = [
                'gross_credit' => $gross,
                'reserved_credit' => $reserved,
                'available_credit' => $available,
            ];
        }

        return $map;
    }

    /**
     * @return array{gross_credit: float, reserved_credit: float, available_credit: float}
     */
    public function creditBalanceForCustomer(string $tenantId, string $customerId, ?string $branchId = null): array
    {
        return $this->creditBalanceMap($tenantId, [$customerId], $branchId)[$customerId] ?? [
            'gross_credit' => 0.0,
            'reserved_credit' => 0.0,
            'available_credit' => 0.0,
        ];
    }

    /**
     * Detailed customer credit ledger payload (sources, applications, refunds, and open invoices).
     *
     * @return array<string, mixed>
     */
    public function creditSummaryForCustomer(string $tenantId, string $customerId, ?string $branchId = null): array
    {
        $balances = $this->creditBalanceForCustomer($tenantId, $customerId, $branchId);

        $receiptSources = ArReceipt::query()
            ->with(['branch:id,name', 'salesOrder:id,so_number'])
            ->where('tenant_id', $tenantId)
            ->where('customer_id', $customerId)
            ->where('status', 'POSTED')
            ->where('unallocated_amount', '>', 0)
            ->when($branchId !== null, static fn ($q) => $q->where('branch_id', $branchId))
            ->orderBy('payment_date')
            ->orderBy('created_at')
            ->get();

        $cnSources = CreditNote::query()
            ->with('branch:id,name')
            ->where('tenant_id', $tenantId)
            ->where('status', 'POSTED')
            ->where('credit_liability_remaining', '>', 0)
            ->whereHas('salesInvoice', static fn ($q) => $q->where('customer_id', $customerId))
            ->when($branchId !== null, static fn ($q) => $q->where('branch_id', $branchId))
            ->orderBy('posted_at')
            ->orderBy('created_at')
            ->get();

        $sources = [];
        foreach ($receiptSources as $rcpt) {
            $sources[] = [
                'source_type' => 'AR_RECEIPT',
                'source_id' => $rcpt->id,
                'source_number' => $rcpt->receipt_number,
                'receipt_type' => $rcpt->receipt_type ?? 'INVOICE_PAYMENT',
                'sales_order_id' => $rcpt->sales_order_id,
                'so_number' => $rcpt->salesOrder?->so_number,
                'branch_id' => $rcpt->branch_id,
                'branch_name' => $rcpt->branch?->name,
                'date' => $rcpt->payment_date?->toDateString() ?? $rcpt->created_at?->toDateString(),
                'created_at' => $rcpt->created_at?->toIso8601String(),
                'original_credit_amount' => (float) $rcpt->received_amount,
                'remaining_amount' => (float) $rcpt->unallocated_amount,
            ];
        }

        foreach ($cnSources as $cn) {
            $sources[] = [
                'source_type' => 'CREDIT_NOTE',
                'source_id' => $cn->id,
                'source_number' => $cn->cn_number,
                'receipt_type' => null,
                'sales_order_id' => null,
                'so_number' => null,
                'branch_id' => $cn->branch_id,
                'branch_name' => $cn->branch?->name,
                'date' => $cn->posted_at?->toDateString() ?? $cn->created_at?->toDateString(),
                'created_at' => $cn->posted_at?->toIso8601String() ?? $cn->created_at?->toIso8601String(),
                'original_credit_amount' => (float) $cn->credit_liability_amount,
                'remaining_amount' => (float) $cn->credit_liability_remaining,
            ];
        }

        usort($sources, static function (array $a, array $b): int {
            $dateCmp = strcmp((string) ($a['date'] ?? ''), (string) ($b['date'] ?? ''));
            if ($dateCmp !== 0) {
                return $dateCmp;
            }

            return strcmp((string) ($a['created_at'] ?? ''), (string) ($b['created_at'] ?? ''));
        });

        $applications = ArCreditApplication::query()
            ->with(['salesInvoice:id,invoice_number', 'branch:id,name', 'applier:id,full_name'])
            ->where('tenant_id', $tenantId)
            ->where('customer_id', $customerId)
            ->when($branchId !== null, static fn ($q) => $q->where('branch_id', $branchId))
            ->orderByDesc('applied_at')
            ->orderByDesc('created_at')
            ->limit(30)
            ->get();

        $appReceiptIds = $applications->where('source_type', 'AR_RECEIPT')->pluck('source_id')->unique()->values()->all();
        $appCnIds = $applications->where('source_type', 'CREDIT_NOTE')->pluck('source_id')->unique()->values()->all();

        $receiptNumberMap = $appReceiptIds === []
            ? []
            : ArReceipt::query()->where('tenant_id', $tenantId)->whereIn('id', $appReceiptIds)->pluck('receipt_number', 'id')->all();
        $cnNumberMap = $appCnIds === []
            ? []
            : CreditNote::query()->where('tenant_id', $tenantId)->whereIn('id', $appCnIds)->pluck('cn_number', 'id')->all();

        $refunds = CustomerRefund::query()
            ->with(['branch:id,name', 'cashBankAccount:id,name', 'requester:id,full_name', 'approver:id,full_name'])
            ->where('tenant_id', $tenantId)
            ->where('customer_id', $customerId)
            ->when($branchId !== null, static fn ($q) => $q->where('branch_id', $branchId))
            ->orderByDesc('created_at')
            ->limit(30)
            ->get();

        $openInvoices = SalesInvoice::query()
            ->with(['branch:id,name', 'salesOrder:id,so_number'])
            ->where('tenant_id', $tenantId)
            ->where('customer_id', $customerId)
            ->whereIn('status', ['ISSUED', 'PARTIALLY_PAID'])
            ->when($branchId !== null, static fn ($q) => $q->where('branch_id', $branchId))
            ->orderByRaw('due_date ASC NULLS LAST')
            ->orderBy('created_at')
            ->get()
            ->filter(static fn (SalesInvoice $inv): bool => round((float) $inv->total_amount - (float) $inv->paid_amount - (float) $inv->credited_amount, 4) > 0.0001)
            ->values();

        return [
            'gross_credit_balance' => $balances['gross_credit'],
            'reserved_refund_balance' => $balances['reserved_credit'],
            'available_credit_balance' => $balances['available_credit'],
            'sources' => array_map(static function (array $row): array {
                unset($row['created_at']);

                return $row;
            }, $sources),
            'applications' => $applications->map(static fn (ArCreditApplication $app): array => [
                'id' => $app->id,
                'application_number' => $app->application_number,
                'sales_invoice_id' => $app->sales_invoice_id,
                'invoice_number' => $app->salesInvoice?->invoice_number ?? '—',
                'branch_id' => $app->branch_id,
                'branch_name' => $app->branch?->name,
                'source_type' => $app->source_type,
                'source_id' => $app->source_id,
                'source_number' => $app->source_type === 'AR_RECEIPT'
                    ? ($receiptNumberMap[$app->source_id] ?? 'RCV')
                    : ($cnNumberMap[$app->source_id] ?? 'CN'),
                'applied_amount' => (float) $app->applied_amount,
                'application_date' => $app->application_date?->toDateString(),
                'applied_by_name' => $app->applier?->full_name,
                'applied_at' => $app->applied_at?->toIso8601String(),
                'journal_entry_id' => $app->journal_entry_id,
                'notes' => $app->notes,
            ])->values()->all(),
            'refunds' => $refunds->map(static fn (CustomerRefund $refund): array => [
                'id' => $refund->id,
                'refund_number' => $refund->refund_number,
                'branch_id' => $refund->branch_id,
                'branch_name' => $refund->branch?->name,
                'cash_bank_account_id' => $refund->cash_bank_account_id,
                'cash_bank_account_name' => $refund->cashBankAccount?->name,
                'amount' => (float) $refund->amount,
                'refund_date' => $refund->refund_date?->toDateString(),
                'transfer_reference' => $refund->transfer_reference,
                'has_payment_proof' => is_string($refund->payment_proof_attachment_key) && $refund->payment_proof_attachment_key !== '',
                'reason' => $refund->reason,
                'notes' => $refund->notes,
                'status' => $refund->status,
                'approval_item_id' => $refund->approval_item_id,
                'journal_entry_id' => $refund->journal_entry_id,
                'requested_by_name' => $refund->requester?->full_name,
                'approved_by_name' => $refund->approver?->full_name,
                'approved_at' => $refund->approved_at?->toIso8601String(),
                'posted_at' => $refund->posted_at?->toIso8601String(),
                'rejection_reason' => $refund->rejection_reason,
                'created_at' => $refund->created_at?->toIso8601String(),
            ])->values()->all(),
            'open_invoices' => $openInvoices->map(static fn (SalesInvoice $inv): array => [
                'id' => $inv->id,
                'invoice_number' => $inv->invoice_number,
                'so_number' => $inv->salesOrder?->so_number,
                'status' => $inv->status,
                'branch_id' => $inv->branch_id,
                'branch_name' => $inv->branch?->name,
                'total_amount' => (float) $inv->total_amount,
                'remaining_balance' => max(
                    0.0,
                    round((float) $inv->total_amount - (float) $inv->paid_amount - (float) $inv->credited_amount, 4),
                ),
                'due_date' => $inv->due_date?->toDateString(),
            ])->values()->all(),
        ];
    }

    /**
     * Atomically locks and consumes customer 2115 credit within a single branch in FIFO order.
     * Caller MUST already hold a transaction and lockForUpdate on the customer row.
     *
     * @return array{ok: true, slices: list<array{source_type: 'AR_RECEIPT'|'CREDIT_NOTE', source_id: string, source_number: string, amount: float}>}|array{ok: false, error: string, message: string}
     */
    public function consumeBranchCreditFifo(
        string $tenantId,
        string $branchId,
        string $customerId,
        float $amount,
        string $mode,
        ?string $excludeRefundId = null,
    ): array {
        $target = round($amount, 4);
        if ($target <= 0.0) {
            return [
                'ok' => false,
                'error' => 'INVALID_CREDIT_AMOUNT',
                'message' => 'Credit consumption amount must be greater than 0.',
            ];
        }

        $receipts = ArReceipt::query()
            ->where('tenant_id', $tenantId)
            ->where('branch_id', $branchId)
            ->where('customer_id', $customerId)
            ->where('status', 'POSTED')
            ->where('unallocated_amount', '>', 0)
            ->orderBy('payment_date')
            ->orderBy('created_at')
            ->lockForUpdate()
            ->get();

        $creditNotes = CreditNote::query()
            ->where('tenant_id', $tenantId)
            ->where('branch_id', $branchId)
            ->where('status', 'POSTED')
            ->where('credit_liability_remaining', '>', 0)
            ->whereHas('salesInvoice', static fn ($q) => $q->where('customer_id', $customerId))
            ->orderBy('posted_at')
            ->orderBy('created_at')
            ->lockForUpdate()
            ->get();

        $reserved = round((float) CustomerRefund::query()
            ->where('tenant_id', $tenantId)
            ->where('branch_id', $branchId)
            ->where('customer_id', $customerId)
            ->where('status', 'PENDING_APPROVAL')
            ->when($excludeRefundId !== null, static fn ($q) => $q->where('id', '!=', $excludeRefundId))
            ->sum('amount'), 4);

        $grossRemaining = round(
            (float) $receipts->sum('unallocated_amount') + (float) $creditNotes->sum('credit_liability_remaining'),
            4,
        );
        $available = max(0.0, round($grossRemaining - $reserved, 4));

        if ($target > ($available + 0.0001)) {
            return [
                'ok' => false,
                'error' => 'INSUFFICIENT_CUSTOMER_CREDIT',
                'message' => sprintf(
                    'Requested amount (Rp %s) exceeds available customer credit (2115) in this branch (Rp %s; reserved for pending refunds: Rp %s).',
                    number_format($target, 0, ',', '.'),
                    number_format($available, 0, ',', '.'),
                    number_format($reserved, 0, ',', '.'),
                ),
            ];
        }

        $queue = [];
        foreach ($receipts as $rcpt) {
            $queue[] = [
                'type' => 'AR_RECEIPT',
                'model' => $rcpt,
                'number' => $rcpt->receipt_number,
                'sort_date' => $rcpt->payment_date?->toDateString() ?? $rcpt->created_at?->toDateString() ?? '9999-12-31',
                'sort_created_at' => $rcpt->created_at?->toIso8601String() ?? '',
                'remaining' => round((float) $rcpt->unallocated_amount, 4),
            ];
        }
        foreach ($creditNotes as $cn) {
            $queue[] = [
                'type' => 'CREDIT_NOTE',
                'model' => $cn,
                'number' => $cn->cn_number,
                'sort_date' => $cn->posted_at?->toDateString() ?? $cn->created_at?->toDateString() ?? '9999-12-31',
                'sort_created_at' => $cn->posted_at?->toIso8601String() ?? $cn->created_at?->toIso8601String() ?? '',
                'remaining' => round((float) $cn->credit_liability_remaining, 4),
            ];
        }

        usort($queue, static function (array $a, array $b): int {
            $dateCmp = strcmp($a['sort_date'], $b['sort_date']);
            if ($dateCmp !== 0) {
                return $dateCmp;
            }

            return strcmp($a['sort_created_at'], $b['sort_created_at']);
        });

        $need = $target;
        $slices = [];

        foreach ($queue as $entry) {
            if ($need <= 0.0001) {
                break;
            }

            $take = min($need, $entry['remaining']);
            $take = round($take, 4);
            if ($take <= 0.0) {
                continue;
            }

            if ($entry['type'] === 'AR_RECEIPT') {
                /** @var ArReceipt $rcpt */
                $rcpt = $entry['model'];
                $newUnallocated = max(0.0, round((float) $rcpt->unallocated_amount - $take, 4));
                if ($mode === 'REFUND') {
                    $newRefunded = round((float) $rcpt->refunded_amount + $take, 4);
                    $rcpt->forceFill([
                        'refunded_amount' => number_format($newRefunded, 4, '.', ''),
                        'unallocated_amount' => number_format($newUnallocated, 4, '.', ''),
                    ])->save();
                } else {
                    $newAllocated = round((float) $rcpt->allocated_amount + $take, 4);
                    $rcpt->forceFill([
                        'allocated_amount' => number_format($newAllocated, 4, '.', ''),
                        'unallocated_amount' => number_format($newUnallocated, 4, '.', ''),
                    ])->save();
                }
            } else {
                /** @var CreditNote $cn */
                $cn = $entry['model'];
                $newRem = max(0.0, round((float) $cn->credit_liability_remaining - $take, 4));
                $cn->forceFill([
                    'credit_liability_remaining' => number_format($newRem, 4, '.', ''),
                ])->save();
            }

            $slices[] = [
                'source_type' => $entry['type'],
                'source_id' => $entry['model']->id,
                'source_number' => $entry['number'],
                'amount' => $take,
            ];

            $need = round($need - $take, 4);
        }

        return ['ok' => true, 'slices' => $slices];
    }
}
