<?php

declare(strict_types=1);

namespace App\Http\Resources\Sales;

use App\Actions\Sales\CreateSalesInvoiceAction;
use App\Models\ArCreditApplication;
use App\Models\ArReceipt;
use App\Models\Branch;
use App\Models\CreditNote;
use App\Models\JournalEntry;
use App\Models\SalesInvoice;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Sales\CustomerCreditPoolService;
use App\Services\Sales\SalesDocumentListSupport;
use App\Services\Sales\SalesDocumentSupportService;
use App\Services\Sales\SalesDocumentTraceService;
use App\Services\Shared\Documents\DocumentAuditTimelineLoader;
use App\Services\Workspace\BrandIdentityResolver;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Query assembly, AR reference lookup, and API payload serialization for SalesInvoice endpoints.
 */
final class SalesInvoiceResource
{
    /** @var list<string> */
    private const VERIFIED_RELATIONS = [
        'branch.businessUnit:id,name,brand_name,logo_data_url',
        'lines.product:id,sku,name,base_uom',
        'lines.salesOrderLine:id,uom_name',
        'creditNotes:id,sales_invoice_id,cn_number,status,total_amount,ar_credited_amount,credit_liability_amount,created_at',
    ];

    public function __construct(
        private readonly BrandIdentityResolver $brandResolver,
        private readonly SalesDocumentTraceService $traceService,
        private readonly DocumentAuditTimelineLoader $auditTimelineLoader,
        private readonly SalesDocumentListSupport $listSupport,
        private readonly ?CustomerCreditPoolService $creditPool = null,
    ) {}

    /** @return list<string> */
    public function relations(): array
    {
        return CreateSalesInvoiceAction::API_RELATIONS;
    }

    public function indexResponse(Request $request, Tenant $tenant, ?Branch $branch): JsonResponse
    {
        [$branchScopeQuery, $baseQuery, $query] = $this->buildFilteredQueries($request, $tenant, $branch);

        $summary = null;
        if ($request->query->has('page') || $request->query->has('per_page')) {
            $openExpr = 'GREATEST(0, total_amount - COALESCE(paid_amount, 0) - COALESCE(credited_amount, 0))';
            $activeCond = "status NOT IN ('DRAFT', 'VOIDED')";
            $openCond = "{$activeCond} AND {$openExpr} > 0.01";
            $overdueCond = "{$openCond} AND due_date IS NOT NULL AND due_date < CURRENT_DATE";
            $currentCond = "{$openCond} AND (due_date IS NULL OR due_date >= CURRENT_DATE)";

            $row = (clone $branchScopeQuery)
                ->toBase()
                ->selectRaw('COUNT(*) as total_count')
                ->selectRaw("SUM(CASE WHEN {$openCond} THEN 1 ELSE 0 END) as open_count")
                ->selectRaw("COALESCE(SUM(CASE WHEN {$openCond} THEN {$openExpr} ELSE 0 END), 0) as open_balance")
                ->selectRaw("COALESCE(SUM(CASE WHEN {$currentCond} THEN {$openExpr} ELSE 0 END), 0) as current_balance")
                ->selectRaw("SUM(CASE WHEN {$overdueCond} THEN 1 ELSE 0 END) as overdue_count")
                ->selectRaw("COALESCE(SUM(CASE WHEN {$overdueCond} THEN {$openExpr} ELSE 0 END), 0) as overdue_balance")
                ->selectRaw("SUM(CASE WHEN status = 'PAID' THEN 1 ELSE 0 END) as paid_count")
                ->selectRaw("SUM(CASE WHEN status = 'PARTIALLY_PAID' THEN 1 ELSE 0 END) as partially_paid_count")
                ->selectRaw("COALESCE(SUM(CASE WHEN {$activeCond} THEN COALESCE(paid_amount, 0) ELSE 0 END), 0) as collected_amount")
                ->selectRaw("SUM(CASE WHEN status = 'DRAFT' THEN 1 ELSE 0 END) as draft_count")
                ->selectRaw("COALESCE(SUM(CASE WHEN status = 'DRAFT' THEN total_amount ELSE 0 END), 0) as draft_amount")
                ->first();

            $summary = [
                'total_count' => (int) ($row->total_count ?? 0),
                'open_count' => (int) ($row->open_count ?? 0),
                'open_balance' => round((float) ($row->open_balance ?? 0), 2),
                'current_balance' => round((float) ($row->current_balance ?? 0), 2),
                'overdue_count' => (int) ($row->overdue_count ?? 0),
                'overdue_balance' => round((float) ($row->overdue_balance ?? 0), 2),
                'paid_count' => (int) ($row->paid_count ?? 0),
                'partially_paid_count' => (int) ($row->partially_paid_count ?? 0),
                'collected_amount' => round((float) ($row->collected_amount ?? 0), 2),
                'draft_count' => (int) ($row->draft_count ?? 0),
                'draft_amount' => round((float) ($row->draft_amount ?? 0), 2),
            ];
        }

        return $this->listSupport->respondList(
            request: $request,
            baseQuery: $baseQuery,
            query: $query,
            serializer: fn (SalesInvoice $inv): array => $this->serializeInvoice($tenant, $inv),
            summary: $summary,
        );
    }

    /** @return list<array<string, mixed>> */
    public function exportRows(Request $request, Tenant $tenant, ?Branch $branch): array
    {
        [, , $query] = $this->buildFilteredQueries($request, $tenant, $branch);

        return $query->limit(2000)->get()->map(fn (SalesInvoice $inv): array => $this->serializeInvoice($tenant, $inv))->values()->all();
    }

    /** @return array{0: Builder<SalesInvoice>, 1: Builder<SalesInvoice>, 2: Builder<SalesInvoice>} */
    private function buildFilteredQueries(Request $request, Tenant $tenant, ?Branch $branch): array
    {
        $params = $this->listSupport->extractListParams($request);

        $branchScopeQuery = SalesInvoice::query()
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($query) => $query->where('branch_id', $branch->id));

        $baseQuery = (clone $branchScopeQuery)
            ->when($params['q'] !== '', function ($query) use ($params): void {
                $q = $params['q'];
                $like = SalesDocumentListSupport::likePattern($q);
                $query->where(function ($sub) use ($like, $q): void {
                    $sub->where('invoice_number', 'ilike', $like)
                        ->orWhere('tax_invoice_no', 'ilike', $like)
                        ->orWhere('ar_payment_reference', 'ilike', $like)
                        ->orWhere('notes', 'ilike', $like)
                        ->orWhereHas('salesOrder', static fn ($soq) => $soq->where('so_number', 'ilike', $like))
                        ->orWhereHas('lines', static fn ($lq) => $lq->where('description', 'ilike', $like));
                    $this->listSupport->orCommonRelationSearch($sub, $q, searchBranch: false);
                });
            });

        $query = (clone $baseQuery)
            ->with($this->relations())
            ->when($params['status'] !== null, static fn ($query) => $query->where('status', $params['status']));

        $this->listSupport->applySort(
            query: $query,
            table: 'sales_invoices',
            numberColumn: 'invoice_number',
            sortKey: $params['sort_key'],
            sortDir: $params['sort_dir'],
            nullableDateColumns: ['due_date' => 'due_date'],
        );

        return [$branchScopeQuery, $baseQuery, $query];
    }

    /** @return array<string, mixed> */
    public function detailPayload(Tenant $tenant, User $actor, SalesInvoice $invoice): array
    {
        $invoice->loadMissing([
            'arAllocations.receipt.cashBankAccount:id,name',
            'arAllocations.receipt.verifier:id,full_name',
            'arCreditApplications.applier:id,full_name',
        ]);

        $payload = $this->serializeInvoice($tenant, $invoice);
        $payload['trace'] = $this->traceService->forSalesInvoice($invoice, $actor, $tenant);
        $payload['audit_timeline'] = $this->auditTimelineLoader->loadForSubject(
            $tenant->id,
            ['AR_VERIFICATION', 'SALES_INVOICE'],
            $invoice->id,
        );

        $receiptsById = [];
        $allocatedByReceiptId = [];

        foreach ($invoice->arAllocations as $allocation) {
            if ($allocation->receipt instanceof ArReceipt) {
                $receiptsById[$allocation->receipt->id] = $allocation->receipt;
                $allocatedByReceiptId[$allocation->receipt->id] = round(
                    ($allocatedByReceiptId[$allocation->receipt->id] ?? 0.0) + (float) $allocation->allocated_amount,
                    4,
                );
            }
        }

        $arJournalIds = JournalEntry::query()
            ->where('tenant_id', $tenant->id)
            ->where('source_type', 'AR_RECEIPT')
            ->where('source_id', $invoice->id)
            ->pluck('id')
            ->all();

        if ($arJournalIds !== []) {
            $journalReceipts = ArReceipt::query()
                ->with(['cashBankAccount:id,name', 'verifier:id,full_name'])
                ->where('tenant_id', $tenant->id)
                ->whereIn('journal_entry_id', $arJournalIds)
                ->get();

            foreach ($journalReceipts as $receipt) {
                if (! isset($receiptsById[$receipt->id])) {
                    $receiptsById[$receipt->id] = $receipt;
                }
            }
        }

        $arReceipts = collect($receiptsById)
            ->sortByDesc(static fn (ArReceipt $receipt): string => $receipt->verified_at?->toIso8601String() ?? '')
            ->values()
            ->map(static function (ArReceipt $receipt) use ($allocatedByReceiptId): array {
                $allocatedToInvoice = $allocatedByReceiptId[$receipt->id] ?? (float) $receipt->allocated_amount;

                return [
                    'id' => $receipt->id,
                    'receipt_number' => $receipt->receipt_number,
                    'receipt_type' => $receipt->receipt_type ?? 'INVOICE_PAYMENT',
                    'payment_date' => $receipt->payment_date?->toDateString(),
                    'transfer_reference' => $receipt->transfer_reference,
                    'has_payment_proof' => is_string($receipt->payment_proof_attachment_key) && $receipt->payment_proof_attachment_key !== '',
                    'cash_bank_account_id' => $receipt->cash_bank_account_id,
                    'cash_bank_account_name' => $receipt->cashBankAccount?->name,
                    'received_amount' => (float) $receipt->received_amount,
                    'allocated_amount' => $allocatedToInvoice,
                    'unallocated_amount' => (float) $receipt->unallocated_amount,
                    'verified_by_name' => $receipt->verifier?->full_name,
                    'verified_at' => $receipt->verified_at?->toIso8601String(),
                    'notes' => $receipt->notes,
                ];
            })
            ->all();

        $activeCreditNotes = $invoice->creditNotes
            ->filter(static fn (CreditNote $cn): bool => ! in_array($cn->status, ['VOIDED', 'REJECTED', 'CANCELLED'], true))
            ->values();

        $receiptUnallocatedSum = round((float) collect($receiptsById)->sum(static fn (ArReceipt $r): float => (float) $r->unallocated_amount), 4);
        $postedCnLiability = round((float) $activeCreditNotes
            ->where('status', 'POSTED')
            ->sum(static fn (CreditNote $cn): float => (float) $cn->credit_liability_amount), 4);

        $payload['ar_receipts'] = $arReceipts;
        $payload['credit_notes'] = $activeCreditNotes->map(static fn (CreditNote $cn): array => [
            'id' => $cn->id,
            'cn_number' => $cn->cn_number,
            'status' => $cn->status,
            'total_amount' => (float) $cn->total_amount,
            'ar_credited_amount' => (float) $cn->ar_credited_amount,
            'credit_liability_amount' => (float) $cn->credit_liability_amount,
            'created_at' => $cn->created_at?->toIso8601String(),
        ])->all();
        $payload['customer_credit_generated'] = round($receiptUnallocatedSum + $postedCnLiability, 4);

        $applications = $invoice->arCreditApplications
            ->sortByDesc(static fn (ArCreditApplication $app): string => $app->applied_at?->toIso8601String() ?? '')
            ->values();
        $appReceiptIds = $applications->where('source_type', 'AR_RECEIPT')->pluck('source_id')->unique()->values()->all();
        $appCnIds = $applications->where('source_type', 'CREDIT_NOTE')->pluck('source_id')->unique()->values()->all();
        $appReceiptNumbers = $appReceiptIds === []
            ? []
            : ArReceipt::query()->where('tenant_id', $tenant->id)->whereIn('id', $appReceiptIds)->pluck('receipt_number', 'id')->all();
        $appCnNumbers = $appCnIds === []
            ? []
            : CreditNote::query()->where('tenant_id', $tenant->id)->whereIn('id', $appCnIds)->pluck('cn_number', 'id')->all();

        $payload['credit_applications'] = $applications->map(static fn (ArCreditApplication $app): array => [
            'id' => $app->id,
            'application_number' => $app->application_number,
            'source_type' => $app->source_type,
            'source_id' => $app->source_id,
            'source_number' => $app->source_type === 'AR_RECEIPT'
                ? ($appReceiptNumbers[$app->source_id] ?? 'RCV')
                : ($appCnNumbers[$app->source_id] ?? 'CN'),
            'applied_amount' => (float) $app->applied_amount,
            'application_date' => $app->application_date?->toDateString(),
            'applied_by_name' => $app->applier?->full_name,
            'applied_at' => $app->applied_at?->toIso8601String(),
            'journal_entry_id' => $app->journal_entry_id,
            'notes' => $app->notes,
        ])->all();

        $customerCreditStats = $invoice->customer_id !== null
            ? ($this->creditPool ?? app(CustomerCreditPoolService::class))->creditBalanceForCustomer(
                $tenant->id,
                $invoice->customer_id,
                $invoice->branch_id,
            )
            : ['available_credit' => 0.0];
        $payload['customer_available_credit'] = (float) $customerCreditStats['available_credit'];

        return $payload;
    }

    /** @return array{data: array<string, mixed>, owner_approved: bool} */
    public function verifiedPayload(Tenant $tenant, SalesInvoice $invoice, bool $ownerApproved): array
    {
        $invoice->loadMissing(self::VERIFIED_RELATIONS);

        return [
            'data' => $this->serializeInvoice($tenant, $invoice),
            'owner_approved' => $ownerApproved,
        ];
    }

    /** @return array{data: array{approval_item_id: string, status: string}, approval_item_id: string, status: string} */
    public function escalatedPayload(string $approvalItemId): array
    {
        return [
            'data' => ['approval_item_id' => $approvalItemId, 'status' => 'ESCALATED'],
            'approval_item_id' => $approvalItemId,
            'status' => 'ESCALATED',
        ];
    }

    /** @return array{recent_customer_references: list<array<string, mixed>>, reference_matches: list<array<string, mixed>>} */
    public function arReferenceContext(Request $request, Tenant $tenant, SalesInvoice $invoice): array
    {
        $reference = trim((string) $request->query('reference', ''));
        $includeRecent = $request->has('include_recent')
            ? filter_var($request->query('include_recent'), FILTER_VALIDATE_BOOLEAN)
            : $reference === '';

        return [
            'recent_customer_references' => $includeRecent && $invoice->customer_id !== null
                ? $this->loadRecentCustomerReferences($tenant, $invoice)
                : [],
            'reference_matches' => $reference !== ''
                ? $this->loadReferenceMatches($tenant, $invoice, $reference)
                : [],
        ];
    }

    /** @return array<string, mixed> */
    public function serializeInvoice(Tenant $tenant, SalesInvoice $inv): array
    {
        $isVoidOrDraft = in_array($inv->status, ['DRAFT', 'VOIDED'], true);
        $open = $isVoidOrDraft
            ? 0.0
            : max(0.0, round((float) $inv->total_amount - (float) $inv->paid_amount - (float) $inv->credited_amount, 4));
        $unpostedCreditNotes = $isVoidOrDraft || ! $inv->relationLoaded('creditNotes')
            ? collect()
            : $inv->creditNotes->filter(static fn (CreditNote $cn): bool => in_array($cn->status, ['DRAFT', 'PENDING_APPROVAL', 'APPROVED'], true));
        $pendingCreditNotes = round((float) $unpostedCreditNotes->sum(static fn (CreditNote $cn): float => (float) $cn->total_amount), 4);
        $pendingCreditNotesCount = $unpostedCreditNotes->count();
        $creditableBalance = $isVoidOrDraft
            ? 0.0
            : max(0.0, round((float) $inv->total_amount - (float) $inv->credited_amount - $pendingCreditNotes, 4));
        $brand = $this->brandResolver->resolve($tenant, $inv->branch?->businessUnit, $inv->branch);

        return [
            'id' => $inv->id,
            'branch_id' => $inv->branch_id,
            'branch_code' => $inv->branch?->code,
            'branch_name' => $inv->branch?->name,
            'branch_address' => $inv->branch?->address,
            'branch_phone' => $inv->branch?->phone_number,
            'brand_name' => $brand['brand_name'],
            'legal_name' => $brand['legal_name'],
            'show_legal_subtitle' => $brand['show_legal_subtitle'],
            'logo_data_url' => $brand['logo_data_url'],
            'sales_order_id' => $inv->sales_order_id,
            'delivery_order_id' => $inv->delivery_order_id,
            'so_number' => $inv->salesOrder?->so_number,
            'customer_id' => $inv->customer_id,
            ...SalesDocumentSupportService::serializeCustomerParty($inv->customer, includeCode: true, includeContact: true),
            'invoice_number' => $inv->invoice_number,
            'tax_invoice_no' => $inv->tax_invoice_no,
            'nsfp_allocation_id' => $inv->nsfp_allocation_id,
            'tax_invoice_date' => $inv->tax_invoice_date?->toDateString(),
            'tax_transaction_code' => $inv->tax_transaction_code ?? '01',
            'invoice_mode' => $inv->invoice_mode ?? 'FULL',
            'progress_percent' => $inv->progress_percent !== null ? (float) $inv->progress_percent : null,
            'progress_label' => $inv->progress_label,
            'status' => $inv->status,
            'total_amount' => (float) $inv->total_amount,
            'voucher_code' => $inv->voucher_code,
            'voucher_discount_amount' => (float) ($inv->voucher_discount_amount ?? 0),
            'loyalty_points_redeemed' => (int) ($inv->loyalty_points_redeemed ?? 0),
            'loyalty_redeem_amount' => (float) ($inv->loyalty_redeem_amount ?? 0),
            'loyalty_points_earned' => (int) ($inv->loyalty_points_earned ?? 0),
            'currency_code' => $inv->currency_code ?? 'IDR',
            'exchange_rate' => (float) ($inv->exchange_rate ?? 1.0),
            'foreign_amount' => (float) ($inv->foreign_amount ?? $inv->total_amount),
            'base_amount' => (float) ($inv->base_amount ?? $inv->total_amount),
            'cost_center_id' => $inv->cost_center_id,
            'department_id' => $inv->department_id,
            'project_id' => $inv->project_id,
            'paid_amount' => (float) $inv->paid_amount,
            'credited_amount' => (float) $inv->credited_amount,
            'remaining_balance' => $open,
            'creditable_balance' => $creditableBalance,
            'pending_credit_notes_amount' => $pendingCreditNotes,
            'pending_credit_notes_count' => $pendingCreditNotesCount,
            'due_date' => $inv->due_date?->toDateString(),
            'notes' => $inv->notes,
            'ar_payment_reference' => $inv->ar_payment_reference,
            'ar_verified_by_name' => $inv->verifier?->full_name,
            'ar_verified_at' => $inv->ar_verified_at?->toIso8601String(),
            ...SalesDocumentSupportService::serializeCreatorParty($inv->created_by, $inv->creator),
            'created_at' => $inv->created_at?->toIso8601String(),
            'lines' => $inv->lines->map(static fn ($l): array => [
                'id' => $l->id,
                'sales_order_line_id' => $l->sales_order_line_id,
                'delivery_order_line_id' => $l->delivery_order_line_id,
                'product_id' => $l->product_id,
                'sku' => $l->product?->sku,
                'product_name' => $l->product?->name,
                'uom_name' => $l->salesOrderLine?->uom_name ?? $l->product?->base_uom,
                'description' => $l->description,
                'qty' => (float) $l->qty,
                'unit_price' => (float) $l->unit_price,
                'tax_rate' => (float) $l->tax_rate,
                'line_total' => (float) $l->line_total,
            ])->values()->all(),
        ];
    }

    /** @return list<array<string, mixed>> */
    private function loadRecentCustomerReferences(Tenant $tenant, SalesInvoice $invoice): array
    {
        $recentRows = SalesInvoice::query()
            ->where('tenant_id', $tenant->id)
            ->where('branch_id', $invoice->branch_id)
            ->where('customer_id', $invoice->customer_id)
            ->where('id', '!=', $invoice->id)
            ->where('status', '!=', 'VOIDED')
            ->whereNotNull('ar_payment_reference')
            ->whereRaw("TRIM(ar_payment_reference) != ''")
            ->orderByDesc('ar_verified_at')
            ->orderByDesc('created_at')
            ->limit(30)
            ->get(['id', 'invoice_number', 'ar_payment_reference', 'ar_cash_bank_account_id', 'paid_amount', 'ar_verified_at']);

        /** @var array<string, array{reference: string, invoice_count: int, total_paid: float, invoice_numbers: list<string>, last_verified_at: ?string, cash_bank_account_id: ?string}> $grouped */
        $grouped = [];
        foreach ($recentRows as $row) {
            $cleanRef = trim((string) $row->ar_payment_reference);
            if ($cleanRef === '') {
                continue;
            }
            $key = mb_strtolower($cleanRef);
            if (! isset($grouped[$key])) {
                if (count($grouped) >= 8) {
                    continue;
                }
                $grouped[$key] = [
                    'reference' => $cleanRef,
                    'invoice_count' => 0,
                    'total_paid' => 0.0,
                    'invoice_numbers' => [],
                    'last_verified_at' => $row->ar_verified_at?->toIso8601String(),
                    'cash_bank_account_id' => $row->ar_cash_bank_account_id,
                ];
            }
            $grouped[$key]['invoice_count']++;
            $grouped[$key]['total_paid'] = round($grouped[$key]['total_paid'] + (float) $row->paid_amount, 4);
            if (count($grouped[$key]['invoice_numbers']) < 5) {
                $grouped[$key]['invoice_numbers'][] = $row->invoice_number;
            }
        }

        return array_values($grouped);
    }

    /** @return list<array<string, mixed>> */
    private function loadReferenceMatches(Tenant $tenant, SalesInvoice $invoice, string $reference): array
    {
        $matches = SalesInvoice::query()
            ->with('customer:id,name')
            ->where('tenant_id', $tenant->id)
            ->where('branch_id', $invoice->branch_id)
            ->where('id', '!=', $invoice->id)
            ->where('status', '!=', 'VOIDED')
            ->whereNotNull('ar_payment_reference')
            ->whereRaw('LOWER(TRIM(ar_payment_reference)) = ?', [mb_strtolower($reference)])
            ->orderByDesc('ar_verified_at')
            ->orderByDesc('created_at')
            ->limit(10)
            ->get(['id', 'invoice_number', 'customer_id', 'paid_amount', 'ar_verified_at']);

        return $matches->map(static fn (SalesInvoice $match): array => [
            'invoice_id' => $match->id,
            'invoice_number' => $match->invoice_number,
            'customer_id' => $match->customer_id,
            'customer_name' => $match->customer?->name ?? 'Unknown Customer',
            'same_customer' => $match->customer_id === $invoice->customer_id,
            'paid_amount' => (float) $match->paid_amount,
            'ar_verified_at' => $match->ar_verified_at?->toIso8601String(),
        ])->values()->all();
    }
}
