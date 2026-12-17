<?php

declare(strict_types=1);

namespace App\Http\Resources\Sales;

use App\Models\Branch;
use App\Models\SalesOrder;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Rbac\DigitalSignaturePolicy;
use App\Services\Rbac\PermissionCatalog;
use App\Services\Sales\SalesDocumentListSupport;
use App\Services\Sales\SalesDocumentSupportService;
use App\Services\Sales\SalesDocumentTraceService;
use App\Services\Shared\Documents\DocumentAuditTimelineLoader;
use App\Services\Workspace\BrandIdentityResolver;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class SalesOrderResource
{
    public function __construct(
        private readonly BrandIdentityResolver $brandResolver,
        private readonly SalesDocumentTraceService $traceService,
        private readonly DocumentAuditTimelineLoader $auditTimelineLoader,
        private readonly SalesDocumentListSupport $listSupport,
    ) {}

    /** @return list<string> */
    public static function relations(): array
    {
        return [
            'branch:id,business_unit_id,code,name,address,phone_number',
            'branch.businessUnit:id,name,brand_name,logo_data_url',
            'customer:id,code,name,pic_name,location_name,avatar_data_url,credit_limit,contact_email,phone_number,tax_id_npwp,payment_terms_days,address',
            'creator:id,full_name,avatar_data_url,signature_data_url',
            'creator.roles:id,code,name,base_built_in_code',
            'approver:id,full_name,signature_data_url',
            'approver.roles:id,code,name,base_built_in_code',
            'salesQuotation:id,quotation_number',
            'lines.product:id,sku,name,base_uom',
            'salesInvoices:id,sales_order_id,invoice_number,invoice_mode,progress_percent,total_amount,status',
        ];
    }

    public function indexResponse(Request $request, Tenant $tenant, ?Branch $branch): JsonResponse
    {
        [$baseQuery, $query] = $this->buildFilteredQueries($request, $tenant, $branch);

        return $this->listSupport->respondList(
            request: $request,
            baseQuery: $baseQuery,
            query: $query,
            serializer: fn (SalesOrder $so): array => $this->serializeOrder($tenant, $so),
        );
    }

    /** @return list<array<string, mixed>> */
    public function exportRows(Request $request, Tenant $tenant, ?Branch $branch): array
    {
        [, $query] = $this->buildFilteredQueries($request, $tenant, $branch);

        return $query->limit(2000)->get()->map(fn (SalesOrder $so): array => $this->serializeOrder($tenant, $so))->values()->all();
    }

    /** @return array{0: Builder<SalesOrder>, 1: Builder<SalesOrder>} */
    private function buildFilteredQueries(Request $request, Tenant $tenant, ?Branch $branch): array
    {
        $deliverableOnly = filter_var($request->query('deliverable_only', false), FILTER_VALIDATE_BOOLEAN);
        $params = $this->listSupport->extractListParams($request);

        $baseQuery = SalesOrder::query()
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($query) => $query->where('branch_id', $branch->id))
            ->when($deliverableOnly, static fn ($query) => $query
                ->whereIn('status', ['CONFIRMED', 'PARTIALLY_DELIVERED', 'INVOICED', 'PARTIALLY_PAID', 'PAID'])
                ->whereHas('lines', static fn ($lineQuery) => $lineQuery->whereRaw('delivered_qty + 0.0001 < ordered_qty'))
            )
            ->when($params['q'] !== '', function ($query) use ($params): void {
                $q = $params['q'];
                $like = SalesDocumentListSupport::likePattern($q);
                $query->where(function ($sub) use ($like, $q): void {
                    $sub->where('so_number', 'ilike', $like)
                        ->orWhere('notes', 'ilike', $like);
                    $this->listSupport->orCommonRelationSearch($sub, $q);
                });
            });

        $query = (clone $baseQuery)
            ->with(self::relations())
            ->when($params['status'] !== null, static fn ($query) => $query->where('status', $params['status']));

        $this->listSupport->applySort(
            query: $query,
            table: 'sales_orders',
            numberColumn: 'so_number',
            sortKey: $params['sort_key'],
            sortDir: $params['sort_dir'],
        );

        return [$baseQuery, $query];
    }

    /** @return array<string, mixed> */
    public function detailPayload(SalesOrder $so, Tenant $tenant, User $actor): array
    {
        $payload = $this->serializeOrder($tenant, $so);
        $payload['trace'] = $this->traceService->forSalesOrder($so, $actor);
        $payload['audit_timeline'] = $this->auditTimelineLoader->loadForSubject(
            $tenant->id,
            ['SO', 'SALES_ORDER'],
            $so->id,
        );

        return ['data' => $payload];
    }

    /** @return array<string, mixed> */
    public function formatMutationOrder(SalesOrder $so, Tenant $tenant): array
    {
        $so->load(self::relations());

        return $this->serializeOrder($tenant, $so);
    }

    /** @return array<string, mixed> */
    public function serializeOrder(Tenant $tenant, SalesOrder $so): array
    {
        $so->loadMissing([
            'branch.businessUnit',
            'customer',
            'creator.roles',
            'approver.roles',
            'salesQuotation',
            'lines.product',
            'salesInvoices',
        ]);
        $brandPayload = $this->brandResolver->resolveApiPayload($tenant, $so->branch);
        $activeInvoices = $so->salesInvoices->where('status', '!=', 'VOIDED');
        $invoicedTotal = round((float) $activeInvoices->sum('total_amount'), 4);
        $invoicedProgressPercent = round((float) $activeInvoices->where('invoice_mode', 'PROGRESS_TERMIN')->sum('progress_percent'), 4);
        $soTotal = (float) $so->total_amount;
        $remainingInvoicableAmount = max(0.0, round($soTotal - $invoicedTotal, 4));

        return [
            'id' => $so->id,
            'branch_id' => $so->branch_id,
            ...$brandPayload,
            'customer_id' => $so->customer_id,
            ...SalesDocumentSupportService::serializeCustomerParty($so->customer, includeCode: true, includeContact: true),
            'customer_payment_terms_days' => $so->customer?->payment_terms_days,
            'customer_credit_limit' => (float) ($so->customer?->credit_limit ?? 0),
            'sales_quotation_id' => $so->sales_quotation_id,
            'quotation_number' => $so->salesQuotation?->quotation_number,
            'so_number' => $so->so_number,
            'status' => $so->status,
            'payment_terms_type' => $so->payment_terms_type,
            'discount_amount' => (float) $so->discount_amount,
            'has_special_discount' => (bool) $so->has_special_discount,
            'total_amount' => (float) $so->total_amount,
            'invoiced_total' => $invoicedTotal,
            'remaining_invoicable_amount' => $remainingInvoicableAmount,
            'invoiced_progress_percent' => $invoicedProgressPercent,
            'currency_code' => $so->currency_code ?? 'IDR',
            'exchange_rate' => (float) ($so->exchange_rate ?? 1.0),
            'foreign_amount' => (float) ($so->foreign_amount ?? $so->total_amount),
            'base_amount' => (float) ($so->base_amount ?? $so->total_amount),
            'notes' => $so->notes,
            ...SalesDocumentSupportService::serializeCreatorParty($so->created_by, $so->creator, includeRoleLabel: true),
            'creator_signature' => DigitalSignaturePolicy::resolveCreatorSignature($so->creator_signature, $so->status, $so->creator),
            'creator_signed_at' => $so->creator_signed_at?->toIso8601String(),
            'approved_by' => $so->approved_by,
            'approved_by_name' => $so->approver?->full_name,
            'approved_by_role_label' => PermissionCatalog::primaryShortRoleLabelForUser($so->approver),
            'approver_signature' => DigitalSignaturePolicy::resolveApproverSignature($so->approver_signature, $so->status, $so->approver),
            'approved_at' => $so->approved_at?->toIso8601String(),
            'submitted_at' => $so->submitted_at?->toIso8601String(),
            'confirmed_at' => $so->confirmed_at?->toIso8601String(),
            'created_at' => $so->created_at?->toIso8601String(),
            'lines' => $so->lines->map(static fn ($l): array => [
                'id' => $l->id,
                'product_id' => $l->product_id,
                'sku' => $l->product?->sku,
                'product_name' => $l->product?->name,
                'uom_name' => $l->uom_name,
                'conversion_to_base' => (float) $l->conversion_to_base,
                'ordered_qty' => (float) $l->ordered_qty,
                'delivered_qty' => (float) $l->delivered_qty,
                'invoiced_qty' => (float) ($l->invoiced_qty ?? 0),
                'remaining_qty' => max(0.0, round((float) $l->ordered_qty - (float) $l->delivered_qty, 4)),
                'remaining_to_invoice_qty' => max(0.0, round((float) $l->ordered_qty - (float) ($l->invoiced_qty ?? 0), 4)),
                'unit_price' => (float) $l->unit_price,
                'discount_amount' => (float) $l->discount_amount,
                'tax_rate' => (float) $l->tax_rate,
                'line_total' => (float) $l->line_total,
            ])->values()->all(),
        ];
    }
}
