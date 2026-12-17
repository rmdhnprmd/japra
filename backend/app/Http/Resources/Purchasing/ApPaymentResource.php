<?php

declare(strict_types=1);

namespace App\Http\Resources\Purchasing;

use App\Models\ApCreditApplication;
use App\Models\ApPayment;
use App\Models\ApPaymentAllocation;
use App\Models\Branch;
use App\Models\Supplier;
use App\Models\Tenant;
use App\Services\Shared\Pagination\OffsetPaginator;
use App\Services\Shared\Pagination\PageRequest;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Query assembly and payload serialization for standalone AP Payments & Supplier Deposits.
 */
final class ApPaymentResource
{
    /** @var list<string> */
    private const INDEX_RELATIONS = [
        'branch:id,code,name',
        'supplier:id,code,name,pic_name,avatar_data_url',
        'cashBankAccount:id,name',
        'payer:id,full_name',
        'purchaseOrder:id,po_number',
        'allocations.supplierBill:id,bill_number',
    ];

    /** @var list<string> */
    private const DETAIL_RELATIONS = [
        'branch:id,code,name',
        'supplier:id,code,name,pic_name,avatar_data_url',
        'cashBankAccount:id,name',
        'payer:id,full_name',
        'purchaseOrder:id,po_number,status,total_amount',
        'journalEntry:id,journal_number,posting_date',
        'allocations.supplierBill:id,bill_number,status,total_amount,pph_withheld_amount,paid_amount,debited_amount,due_date',
    ];

    public function __construct(
        private readonly OffsetPaginator $paginator,
    ) {}

    public function indexResponse(Request $request, Tenant $tenant, ?Branch $branch): JsonResponse
    {
        [$baseQuery, $query] = $this->buildFilteredQueries($request, $tenant, $branch);

        if ($request->query->has('page') || $request->query->has('per_page')) {
            $typeCounts = $this->paginator->countByStatus($baseQuery, 'payment_type');
            $unallocatedCount = (clone $baseQuery)->where('unallocated_amount', '>', 0)->count();
            $page = $this->paginator->paginate($query, PageRequest::fromRequest($request));

            return response()->json([
                'data' => collect($page->items())->map(fn (ApPayment $p): array => $this->serializeListRow($p))->values()->all(),
                'pagination' => $this->paginator->formatMeta($page),
                'type_counts' => $typeCounts,
                'unallocated_count' => $unallocatedCount,
            ]);
        }

        $items = $query->limit(150)->get();

        return response()->json([
            'data' => $items->map(fn (ApPayment $p): array => $this->serializeListRow($p))->values()->all(),
        ]);
    }

    /** @return list<array<string, mixed>> */
    public function exportRows(Request $request, Tenant $tenant, ?Branch $branch): array
    {
        [, $query] = $this->buildFilteredQueries($request, $tenant, $branch);

        return $query->limit(2000)->get()->map(fn (ApPayment $p): array => $this->serializeListRow($p))->values()->all();
    }

    /** @return array{0: Builder<ApPayment>, 1: Builder<ApPayment>} */
    private function buildFilteredQueries(Request $request, Tenant $tenant, ?Branch $branch): array
    {
        $q = trim((string) $request->query('q', ''));
        $typeFilter = strtoupper(trim((string) $request->query('payment_type', 'ALL')));
        $unallocatedOnly = filter_var($request->query('unallocated_only', false), FILTER_VALIDATE_BOOLEAN);
        $supplierId = $request->query('supplier_id') ? trim((string) $request->query('supplier_id')) : null;
        $sortKey = strtolower(trim((string) $request->query('sort', '')));
        $sortDir = strtolower(trim((string) $request->query('dir', 'desc'))) === 'asc' ? 'asc' : 'desc';

        $baseQuery = ApPayment::query()
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($query) => $query->where('branch_id', $branch->id))
            ->when($supplierId !== null && $supplierId !== '', static fn ($query) => $query->where('supplier_id', $supplierId))
            ->when($unallocatedOnly, static fn ($query) => $query->where('unallocated_amount', '>', 0))
            ->when($q !== '', static function ($query) use ($q): void {
                $like = '%'.addcslashes($q, '%_\\').'%';
                $query->where(static function ($sub) use ($like): void {
                    $sub->where('payment_number', 'ilike', $like)
                        ->orWhere('transfer_reference', 'ilike', $like)
                        ->orWhere('notes', 'ilike', $like)
                        ->orWhereHas('supplier', static fn ($sq) => $sq->where('code', 'ilike', $like)->orWhere('name', 'ilike', $like)->orWhere('pic_name', 'ilike', $like))
                        ->orWhereHas('purchaseOrder', static fn ($pq) => $pq->where('po_number', 'ilike', $like))
                        ->orWhereHas('allocations.supplierBill', static fn ($bq) => $bq->where('bill_number', 'ilike', $like));
                });
            });

        $query = (clone $baseQuery)
            ->with(self::INDEX_RELATIONS)
            ->when($typeFilter !== '' && $typeFilter !== 'ALL', static fn ($query) => $query->where('payment_type', $typeFilter));

        match ($sortKey) {
            'number' => $query->orderBy('payment_number', $sortDir),
            'date' => $query->orderBy('payment_date', $sortDir)->orderBy('created_at', $sortDir),
            'supplier' => $query->orderBy(
                Supplier::select('name')->whereColumn('suppliers.id', 'ap_payments.supplier_id')->limit(1),
                $sortDir,
            ),
            'paid' => $query->orderBy('paid_amount', $sortDir),
            'unallocated' => $query->orderBy('unallocated_amount', $sortDir),
            default => $query->orderByDesc('payment_date')->orderByDesc('created_at'),
        };
        if ($sortKey !== '' && $sortKey !== 'date') {
            $query->orderByDesc('created_at');
        }

        return [$baseQuery, $query];
    }

    /** @return array<string, mixed> */
    public function detailPayload(Tenant $tenant, ApPayment $payment): array
    {
        $payment->loadMissing(self::DETAIL_RELATIONS);

        $applications = ApCreditApplication::query()
            ->with(['supplierBill:id,bill_number', 'applier:id,full_name'])
            ->where('tenant_id', $tenant->id)
            ->where('source_type', 'AP_PAYMENT')
            ->where('source_id', $payment->id)
            ->orderByDesc('applied_at')
            ->orderByDesc('created_at')
            ->get();

        $payload = $this->serializeBase($payment);
        $payload['journal_number'] = $payment->journalEntry?->journal_number;
        $payload['purchase_order_status'] = $payment->purchaseOrder?->status;
        $payload['purchase_order_total'] = $payment->purchaseOrder !== null ? (float) $payment->purchaseOrder->total_amount : null;
        $payload['allocations_count'] = $payment->allocations->count();
        $payload['allocations'] = $payment->allocations->map(static function (ApPaymentAllocation $alloc): array {
            $bill = $alloc->supplierBill;

            return [
                'id' => $alloc->id,
                'supplier_bill_id' => $alloc->supplier_bill_id,
                'bill_number' => $bill?->bill_number ?? '—',
                'bill_status' => $bill?->status,
                'bill_total' => $bill !== null ? (float) $bill->total_amount : null,
                'bill_pph_withheld' => $bill !== null ? (float) ($bill->pph_withheld_amount ?? 0.0) : null,
                'bill_net_payable' => $bill !== null ? $bill->netPayableAmount() : null,
                'bill_remaining_balance' => $bill !== null
                    ? $bill->openBalance()
                    : null,
                'due_date' => $bill?->due_date?->toDateString(),
                'allocated_amount' => (float) $alloc->allocated_amount,
                'allocated_at' => $alloc->allocated_at?->toIso8601String(),
            ];
        })->values()->all();
        $payload['credit_applications'] = $applications->map(static fn (ApCreditApplication $app): array => [
            'id' => $app->id,
            'application_number' => $app->application_number,
            'supplier_bill_id' => $app->supplier_bill_id,
            'bill_number' => $app->supplierBill?->bill_number ?? '—',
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
    private function serializeListRow(ApPayment $payment): array
    {
        $payload = $this->serializeBase($payment);
        $payload['allocations_count'] = $payment->allocations->count();
        $payload['bill_numbers'] = $payment->allocations
            ->map(static fn (ApPaymentAllocation $alloc): ?string => $alloc->supplierBill?->bill_number)
            ->filter(static fn (?string $num): bool => $num !== null && $num !== '')
            ->values()
            ->all();

        return $payload;
    }

    /** @return array<string, mixed> */
    private function serializeBase(ApPayment $payment): array
    {
        return [
            'id' => $payment->id,
            'branch_id' => $payment->branch_id,
            'branch_code' => $payment->branch?->code,
            'branch_name' => $payment->branch?->name,
            'supplier_id' => $payment->supplier_id,
            'supplier_code' => $payment->supplier?->code,
            'supplier_name' => $payment->supplier?->name,
            'supplier_pic_name' => $payment->supplier?->pic_name,
            'supplier_avatar_data_url' => $payment->supplier?->avatar_data_url,
            'purchase_order_id' => $payment->purchase_order_id,
            'po_number' => $payment->purchaseOrder?->po_number,
            'payment_number' => $payment->payment_number,
            'payment_type' => $payment->payment_type ?? 'BILL_PAYMENT',
            'status' => $payment->status,
            'cash_bank_account_id' => $payment->cash_bank_account_id,
            'cash_bank_account_name' => $payment->cashBankAccount?->name,
            'payment_date' => $payment->payment_date?->toDateString(),
            'transfer_reference' => $payment->transfer_reference,
            'has_payment_proof' => is_string($payment->payment_proof_attachment_key) && $payment->payment_proof_attachment_key !== '',
            'paid_amount' => (float) $payment->paid_amount,
            'pph_tax_mapping_id' => $payment->pph_tax_mapping_id,
            'pph_tax_category' => $payment->pph_tax_category,
            'pph_tax_object_code' => $payment->pph_tax_object_code,
            'pph_tax_rate' => $payment->pph_tax_rate !== null ? (float) $payment->pph_tax_rate : null,
            'pph_dpp_amount' => $payment->pph_dpp_amount !== null ? (float) $payment->pph_dpp_amount : null,
            'pph_withheld_amount' => (float) ($payment->pph_withheld_amount ?? 0.0),
            'gross_settlement_amount' => round((float) $payment->paid_amount + (float) ($payment->pph_withheld_amount ?? 0.0), 4),
            'pph_certificate_number' => $payment->pph_certificate_number,
            'pph_certificate_date' => $payment->pph_certificate_date?->toDateString(),
            'withholding_tax_certificate_id' => $payment->withholding_tax_certificate_id,
            'currency_code' => $payment->currency_code ?? 'IDR',
            'exchange_rate' => (float) ($payment->exchange_rate ?? 1.0),
            'foreign_amount' => (float) ($payment->foreign_amount ?? $payment->paid_amount),
            'base_amount' => (float) ($payment->base_amount ?? $payment->paid_amount),
            'realized_fx_gain_loss' => (float) ($payment->realized_fx_gain_loss ?? 0.0),
            'allocated_amount' => (float) $payment->allocated_amount,
            'unallocated_amount' => (float) $payment->unallocated_amount,
            'journal_entry_id' => $payment->journal_entry_id,
            'paid_by_name' => $payment->payer?->full_name,
            'paid_at' => $payment->paid_at?->toIso8601String(),
            'notes' => $payment->notes,
            'created_at' => $payment->created_at?->toIso8601String(),
        ];
    }
}
