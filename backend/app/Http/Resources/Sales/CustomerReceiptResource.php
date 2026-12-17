<?php

declare(strict_types=1);

namespace App\Http\Resources\Sales;

use App\Models\ArAllocation;
use App\Models\ArCreditApplication;
use App\Models\ArReceipt;
use App\Models\Branch;
use App\Models\Customer;
use App\Models\Tenant;
use App\Services\Sales\SalesDocumentListSupport;
use App\Services\Shared\Pagination\OffsetPaginator;
use App\Services\Shared\Pagination\PageRequest;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Query assembly and payload serialization for standalone Customer Receipts & Deposits.
 */
final class CustomerReceiptResource
{
    /** @var list<string> */
    private const INDEX_RELATIONS = [
        'branch:id,code,name',
        'customer:id,code,name,pic_name,location_name,avatar_data_url',
        'cashBankAccount:id,name',
        'verifier:id,full_name',
        'salesOrder:id,so_number',
        'allocations.salesInvoice:id,invoice_number',
    ];

    /** @var list<string> */
    private const DETAIL_RELATIONS = [
        'branch:id,code,name',
        'customer:id,code,name,pic_name,location_name,avatar_data_url',
        'cashBankAccount:id,name',
        'verifier:id,full_name',
        'salesOrder:id,so_number,status,total_amount',
        'journalEntry:id,journal_number,posting_date',
        'allocations.salesInvoice:id,invoice_number,status,total_amount,paid_amount,credited_amount,due_date',
    ];

    public function __construct(
        private readonly OffsetPaginator $paginator,
    ) {}

    public function indexResponse(Request $request, Tenant $tenant, ?Branch $branch): JsonResponse
    {
        [$baseQuery, $query] = $this->buildFilteredQueries($request, $tenant, $branch);

        if ($request->query->has('page') || $request->query->has('per_page')) {
            $typeCounts = $this->paginator->countByStatus($baseQuery, 'receipt_type');
            $unallocatedCount = (clone $baseQuery)->where('unallocated_amount', '>', 0)->count();
            $page = $this->paginator->paginate($query, PageRequest::fromRequest($request));

            return response()->json([
                'data' => collect($page->items())->map(fn (ArReceipt $r): array => $this->serializeListRow($r))->values()->all(),
                'pagination' => $this->paginator->formatMeta($page),
                'type_counts' => $typeCounts,
                'unallocated_count' => $unallocatedCount,
            ]);
        }

        $items = $query->limit(150)->get();

        return response()->json([
            'data' => $items->map(fn (ArReceipt $r): array => $this->serializeListRow($r))->values()->all(),
        ]);
    }

    /** @return list<array<string, mixed>> */
    public function exportRows(Request $request, Tenant $tenant, ?Branch $branch): array
    {
        [, $query] = $this->buildFilteredQueries($request, $tenant, $branch);

        return $query->limit(2000)->get()->map(fn (ArReceipt $r): array => $this->serializeListRow($r))->values()->all();
    }

    /** @return array{0: Builder<ArReceipt>, 1: Builder<ArReceipt>} */
    private function buildFilteredQueries(Request $request, Tenant $tenant, ?Branch $branch): array
    {
        $q = trim((string) $request->query('q', ''));
        $receiptTypeFilter = strtoupper(trim((string) $request->query('receipt_type', 'ALL')));
        $unallocatedOnly = filter_var($request->query('unallocated_only', false), FILTER_VALIDATE_BOOLEAN);
        $customerId = $request->query('customer_id') ? trim((string) $request->query('customer_id')) : null;
        $sortKey = strtolower(trim((string) $request->query('sort', '')));
        $sortDir = strtolower(trim((string) $request->query('dir', 'desc'))) === 'asc' ? 'asc' : 'desc';

        $baseQuery = ArReceipt::query()
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($query) => $query->where('branch_id', $branch->id))
            ->when($customerId !== null && $customerId !== '', static fn ($query) => $query->where('customer_id', $customerId))
            ->when($unallocatedOnly, static fn ($query) => $query->where('unallocated_amount', '>', 0))
            ->when($q !== '', function ($query) use ($q): void {
                $like = SalesDocumentListSupport::likePattern($q);
                $query->where(function ($sub) use ($like, $q): void {
                    $sub->where('receipt_number', 'ilike', $like)
                        ->orWhere('transfer_reference', 'ilike', $like)
                        ->orWhere('notes', 'ilike', $like)
                        ->orWhereHas('customer', static fn ($cq) => $cq->matchingSearch($q))
                        ->orWhereHas('salesOrder', static fn ($sq) => $sq->where('so_number', 'ilike', $like))
                        ->orWhereHas('allocations.salesInvoice', static fn ($iq) => $iq->where('invoice_number', 'ilike', $like));
                });
            });

        $query = (clone $baseQuery)
            ->with(self::INDEX_RELATIONS)
            ->when(
                $receiptTypeFilter !== '' && $receiptTypeFilter !== 'ALL',
                static fn ($query) => $query->where('receipt_type', $receiptTypeFilter),
            );

        match ($sortKey) {
            'number' => $query->orderBy('receipt_number', $sortDir),
            'date' => $query->orderBy('payment_date', $sortDir)->orderBy('created_at', $sortDir),
            'customer' => $query->orderBy(
                Customer::select('name')->whereColumn('customers.id', 'ar_receipts.customer_id')->limit(1),
                $sortDir,
            ),
            'received' => $query->orderBy('received_amount', $sortDir),
            'unallocated' => $query->orderBy('unallocated_amount', $sortDir),
            default => $query->orderByDesc('payment_date')->orderByDesc('created_at'),
        };

        if ($sortKey !== '' && $sortKey !== 'date') {
            $query->orderByDesc('created_at');
        }

        return [$baseQuery, $query];
    }

    /** @return array<string, mixed> */
    public function detailPayload(Tenant $tenant, ArReceipt $receipt): array
    {
        $receipt->loadMissing(self::DETAIL_RELATIONS);

        $applications = ArCreditApplication::query()
            ->with(['salesInvoice:id,invoice_number', 'applier:id,full_name'])
            ->where('tenant_id', $tenant->id)
            ->where('source_type', 'AR_RECEIPT')
            ->where('source_id', $receipt->id)
            ->orderByDesc('applied_at')
            ->orderByDesc('created_at')
            ->get();

        $payload = $this->serializeBase($receipt);
        $payload['journal_number'] = $receipt->journalEntry?->journal_number;
        $payload['sales_order_status'] = $receipt->salesOrder?->status;
        $payload['sales_order_total'] = $receipt->salesOrder !== null ? (float) $receipt->salesOrder->total_amount : null;
        $payload['allocations_count'] = $receipt->allocations->count();
        $payload['allocations'] = $receipt->allocations->map(static function (ArAllocation $alloc): array {
            $inv = $alloc->salesInvoice;

            return [
                'id' => $alloc->id,
                'sales_invoice_id' => $alloc->sales_invoice_id,
                'invoice_number' => $inv?->invoice_number ?? '—',
                'invoice_status' => $inv?->status,
                'invoice_total' => $inv !== null ? (float) $inv->total_amount : null,
                'invoice_remaining_balance' => $inv !== null
                    ? max(0.0, round((float) $inv->total_amount - (float) $inv->paid_amount - (float) $inv->credited_amount, 4))
                    : null,
                'due_date' => $inv?->due_date?->toDateString(),
                'allocated_amount' => (float) $alloc->allocated_amount,
                'allocated_at' => $alloc->allocated_at?->toIso8601String(),
            ];
        })->values()->all();
        $payload['credit_applications'] = $applications->map(static fn (ArCreditApplication $app): array => [
            'id' => $app->id,
            'application_number' => $app->application_number,
            'sales_invoice_id' => $app->sales_invoice_id,
            'invoice_number' => $app->salesInvoice?->invoice_number ?? '—',
            'applied_amount' => (float) $app->applied_amount,
            'application_date' => $app->application_date?->toDateString(),
            'applied_by_name' => $app->applier?->full_name,
            'applied_at' => $app->applied_at?->toIso8601String(),
            'journal_entry_id' => $app->journal_entry_id,
            'notes' => $app->notes,
        ])->values()->all();

        return $payload;
    }

    /** @return array<string, mixed> */
    private function serializeListRow(ArReceipt $receipt): array
    {
        $payload = $this->serializeBase($receipt);
        $payload['allocations_count'] = $receipt->allocations->count();
        $payload['invoice_numbers'] = $receipt->allocations
            ->map(static fn (ArAllocation $alloc): ?string => $alloc->salesInvoice?->invoice_number)
            ->filter(static fn (?string $num): bool => $num !== null && $num !== '')
            ->values()
            ->all();

        return $payload;
    }

    /** @return array<string, mixed> */
    private function serializeBase(ArReceipt $receipt): array
    {
        return [
            'id' => $receipt->id,
            'branch_id' => $receipt->branch_id,
            'branch_code' => $receipt->branch?->code,
            'branch_name' => $receipt->branch?->name,
            'customer_id' => $receipt->customer_id,
            'customer_code' => $receipt->customer?->code,
            'customer_name' => $receipt->customer?->name,
            'customer_pic_name' => $receipt->customer?->pic_name,
            'customer_location_name' => $receipt->customer?->location_name,
            'customer_avatar_data_url' => $receipt->customer?->avatar_data_url,
            'sales_order_id' => $receipt->sales_order_id,
            'so_number' => $receipt->salesOrder?->so_number,
            'receipt_number' => $receipt->receipt_number,
            'receipt_type' => $receipt->receipt_type ?? 'INVOICE_PAYMENT',
            'status' => $receipt->status,
            'cash_bank_account_id' => $receipt->cash_bank_account_id,
            'cash_bank_account_name' => $receipt->cashBankAccount?->name,
            'payment_date' => $receipt->payment_date?->toDateString(),
            'transfer_reference' => $receipt->transfer_reference,
            'has_payment_proof' => is_string($receipt->payment_proof_attachment_key) && $receipt->payment_proof_attachment_key !== '',
            'received_amount' => (float) $receipt->received_amount,
            'currency_code' => $receipt->currency_code ?? 'IDR',
            'exchange_rate' => (float) ($receipt->exchange_rate ?? 1.0),
            'foreign_amount' => (float) ($receipt->foreign_amount ?? $receipt->received_amount),
            'base_amount' => (float) ($receipt->base_amount ?? $receipt->received_amount),
            'realized_fx_gain_loss' => (float) ($receipt->realized_fx_gain_loss ?? 0.0),
            'allocated_amount' => (float) $receipt->allocated_amount,
            'refunded_amount' => (float) $receipt->refunded_amount,
            'unallocated_amount' => (float) $receipt->unallocated_amount,
            'pph_withheld_amount' => (float) ($receipt->pph_withheld_amount ?? 0.0),
            'pph_tax_category' => $receipt->pph_tax_category,
            'pph_tax_rate' => $receipt->pph_tax_rate !== null ? (float) $receipt->pph_tax_rate : null,
            'pph_certificate_number' => $receipt->pph_certificate_number,
            'pph_certificate_date' => $receipt->pph_certificate_date?->toDateString(),
            'withholding_tax_certificate_id' => $receipt->withholding_tax_certificate_id,
            'journal_entry_id' => $receipt->journal_entry_id,
            'approval_item_id' => $receipt->approval_item_id,
            'verified_by_name' => $receipt->verifier?->full_name,
            'verified_at' => $receipt->verified_at?->toIso8601String(),
            'notes' => $receipt->notes,
            'created_at' => $receipt->created_at?->toIso8601String(),
        ];
    }
}
