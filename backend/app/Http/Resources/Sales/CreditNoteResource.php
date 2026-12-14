<?php

declare(strict_types=1);

namespace App\Http\Resources\Sales;

use App\Actions\Sales\ManageCreditNoteAction;
use App\Models\Branch;
use App\Models\CreditNote;
use App\Models\Customer;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Sales\SalesDocumentListSupport;
use App\Services\Sales\SalesDocumentSupportService;
use App\Services\Sales\SalesDocumentTraceService;
use App\Services\Shared\Documents\DocumentAuditTimelineLoader;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class CreditNoteResource
{
    public function __construct(
        private readonly SalesDocumentTraceService $traceService,
        private readonly DocumentAuditTimelineLoader $auditTimelineLoader,
        private readonly SalesDocumentListSupport $listSupport,
    ) {}

    /**
     * @return list<string>
     */
    public static function relations(): array
    {
        return ManageCreditNoteAction::API_RELATIONS;
    }

    public function indexResponse(Request $request, Tenant $tenant, ?Branch $branch): JsonResponse
    {
        [$baseQuery, $query] = $this->buildFilteredQueries($request, $tenant, $branch);

        return $this->listSupport->respondList(
            request: $request,
            baseQuery: $baseQuery,
            query: $query,
            serializer: fn (CreditNote $cn): array => $this->serializeCreditNote($cn),
        );
    }

    /** @return list<array<string, mixed>> */
    public function exportRows(Request $request, Tenant $tenant, ?Branch $branch): array
    {
        [, $query] = $this->buildFilteredQueries($request, $tenant, $branch);

        return $query->limit(2000)->get()->map(fn (CreditNote $cn): array => $this->serializeCreditNote($cn))->values()->all();
    }

    /** @return array{0: \Illuminate\Database\Eloquent\Builder<CreditNote>, 1: \Illuminate\Database\Eloquent\Builder<CreditNote>} */
    private function buildFilteredQueries(Request $request, Tenant $tenant, ?Branch $branch): array
    {
        $params = $this->listSupport->extractListParams($request);

        $baseQuery = CreditNote::query()
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($query) => $query->where('branch_id', $branch->id))
            ->when($params['q'] !== '', function ($query) use ($params): void {
                $q = $params['q'];
                $like = SalesDocumentListSupport::likePattern($q);
                $query->where(function ($sub) use ($like, $q): void {
                    $sub->where('cn_number', 'ilike', $like)
                        ->orWhere('reason', 'ilike', $like)
                        ->orWhereHas('salesInvoice', static fn ($iq) => $iq->where('invoice_number', 'ilike', $like)
                            ->orWhereHas('customer', static fn ($cq) => $cq->matchingSearch($q)));
                    $this->listSupport->orCommonRelationSearch($sub, $q, searchCustomer: false);
                });
            });

        $query = (clone $baseQuery)
            ->with(self::relations())
            ->when($params['status'] !== null, static fn ($query) => $query->where('status', $params['status']));

        $this->listSupport->applySort(
            query: $query,
            table: 'credit_notes',
            numberColumn: 'cn_number',
            sortKey: $params['sort_key'],
            sortDir: $params['sort_dir'],
            nullableDateColumns: ['return' => 'return_received_at'],
            customerSort: static function ($qBuilder, string $dir): void {
                $qBuilder->orderBy(
                    Customer::select('customers.name')
                        ->join('sales_invoices', 'sales_invoices.customer_id', '=', 'customers.id')
                        ->whereColumn('sales_invoices.id', 'credit_notes.sales_invoice_id')
                        ->limit(1),
                    $dir,
                );
            },
        );

        return [$baseQuery, $query];
    }

    /**
     * @return array<string, mixed>
     */
    public function detailPayload(CreditNote $cn, Tenant $tenant, User $actor): array
    {
        $payload = $this->serializeCreditNote($cn);
        $payload['trace'] = $this->traceService->forCreditNote($cn, $actor, $tenant);
        $payload['audit_timeline'] = $this->auditTimelineLoader->loadForSubject(
            $tenant->id,
            ['CREDIT_NOTE'],
            $cn->id,
        );

        return ['data' => $payload];
    }

    /**
     * @return array<string, mixed>
     */
    public function serializeCreditNote(CreditNote $cn): array
    {
        return [
            'id' => $cn->id,
            'branch_id' => $cn->branch_id,
            'branch_code' => $cn->branch?->code,
            'branch_name' => $cn->branch?->name,
            'sales_invoice_id' => $cn->sales_invoice_id,
            'invoice_number' => $cn->salesInvoice?->invoice_number,
            'customer_id' => $cn->salesInvoice?->customer_id,
            ...SalesDocumentSupportService::serializeCustomerParty(
                $cn->salesInvoice?->customer,
                includeCode: true,
                includeContact: true,
            ),
            'cn_number' => $cn->cn_number,
            'status' => $cn->status,
            'total_amount' => (float) $cn->total_amount,
            'ar_credited_amount' => (float) $cn->ar_credited_amount,
            'credit_liability_amount' => (float) $cn->credit_liability_amount,
            'reason' => $cn->reason,
            'notes' => $cn->notes,
            ...SalesDocumentSupportService::serializeCreatorParty($cn->created_by, $cn->creator),
            'approved_by_name' => $cn->approver?->full_name,
            'return_received_by_name' => $cn->returnReceiver?->full_name,
            'return_received_at' => $cn->return_received_at?->toIso8601String(),
            'posted_by_name' => $cn->poster?->full_name,
            'posted_at' => $cn->posted_at?->toIso8601String(),
            'created_at' => $cn->created_at?->toIso8601String(),
            'lines' => $cn->lines->map(static fn ($l): array => [
                'id' => $l->id,
                'product_id' => $l->product_id,
                'sku' => $l->product?->sku,
                'product_name' => $l->product?->name,
                'return_condition' => $l->return_condition,
                'qty' => (float) $l->qty,
                'unit_price' => (float) $l->unit_price,
                'tax_rate' => (float) $l->tax_rate,
                'line_total' => (float) $l->line_total,
            ])->values()->all(),
        ];
    }
}
