<?php

declare(strict_types=1);

namespace App\Http\Resources\Sales;

use App\Models\Branch;
use App\Models\SalesOrder;
use App\Models\SalesQuotation;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Rbac\DigitalSignaturePolicy;
use App\Services\Sales\SalesDocumentListSupport;
use App\Services\Sales\SalesDocumentSupportService;
use App\Services\Sales\SalesDocumentTraceService;
use App\Services\Workspace\BrandIdentityResolver;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class SalesQuotationResource
{
    public function __construct(
        private readonly BrandIdentityResolver $brandResolver,
        private readonly SalesDocumentTraceService $traceService,
        private readonly SalesDocumentListSupport $listSupport,
        private readonly SalesOrderResource $orderResource,
    ) {}

    /**
     * @return list<string>
     */
    public static function relations(): array
    {
        return [
            'branch:id,business_unit_id,code,name,address,phone_number',
            'branch.businessUnit:id,name,brand_name,logo_data_url',
            'customer:id,code,name,pic_name,location_name,avatar_data_url,contact_email,phone_number,tax_id_npwp,payment_terms_days,address',
            'creator:id,full_name,avatar_data_url,signature_data_url',
            'creator.roles:id,code,name,base_built_in_code',
            'lines.product:id,sku,name,base_uom',
        ];
    }

    public function indexResponse(Request $request, Tenant $tenant, ?Branch $branch): JsonResponse
    {
        [$baseQuery, $query] = $this->buildFilteredQueries($request, $tenant, $branch);

        $statusCountsOverride = null;
        if ($request->query->has('page') || $request->query->has('per_page')) {
            $rawCounts = (clone $baseQuery)
                ->selectRaw("CASE WHEN converted_sales_order_id IS NOT NULL THEN 'CONVERTED' ELSE status END as effective_status, count(*) as aggregate")
                ->groupByRaw("CASE WHEN converted_sales_order_id IS NOT NULL THEN 'CONVERTED' ELSE status END")
                ->pluck('aggregate', 'effective_status')
                ->map(static fn ($count): int => (int) $count)
                ->all();
            $statusCountsOverride = array_merge(['ALL' => array_sum($rawCounts)], $rawCounts);
        }

        return $this->listSupport->respondList(
            request: $request,
            baseQuery: $baseQuery,
            query: $query,
            serializer: fn (SalesQuotation $sq): array => $this->serializeQuotation($tenant, $sq),
            statusCountsOverride: $statusCountsOverride,
        );
    }

    /** @return list<array<string, mixed>> */
    public function exportRows(Request $request, Tenant $tenant, ?Branch $branch): array
    {
        [, $query] = $this->buildFilteredQueries($request, $tenant, $branch);

        return $query->limit(2000)->get()->map(fn (SalesQuotation $sq): array => $this->serializeQuotation($tenant, $sq))->values()->all();
    }

    /** @return array{0: Builder<SalesQuotation>, 1: Builder<SalesQuotation>} */
    private function buildFilteredQueries(Request $request, Tenant $tenant, ?Branch $branch): array
    {
        $params = $this->listSupport->extractListParams($request);

        $baseQuery = SalesQuotation::query()
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($query) => $query->where('branch_id', $branch->id))
            ->when($params['q'] !== '', function ($query) use ($params): void {
                $q = $params['q'];
                $like = SalesDocumentListSupport::likePattern($q);
                $query->where(function ($sub) use ($like, $q): void {
                    $sub->where('quotation_number', 'ilike', $like)
                        ->orWhere('notes', 'ilike', $like);
                    $this->listSupport->orCommonRelationSearch($sub, $q);
                });
            });

        $query = (clone $baseQuery)
            ->with(self::relations())
            ->when($params['status'] !== null, static function ($query) use ($params): void {
                if ($params['status'] === 'CONVERTED') {
                    $query->whereNotNull('converted_sales_order_id');
                } else {
                    $query->where('status', $params['status'])
                        ->whereNull('converted_sales_order_id');
                }
            });

        $this->listSupport->applySort(
            query: $query,
            table: 'sales_quotations',
            numberColumn: 'quotation_number',
            sortKey: $params['sort_key'],
            sortDir: $params['sort_dir'],
            nullableDateColumns: ['valid_until' => 'valid_until'],
        );

        return [$baseQuery, $query];
    }

    /**
     * @return array<string, mixed>
     */
    public function detailPayload(SalesQuotation $sq, Tenant $tenant, User $actor): array
    {
        $payload = $this->serializeQuotation($tenant, $sq);
        $payload['trace'] = $this->traceService->forQuotation($sq, $actor);

        return ['data' => $payload];
    }

    /**
     * @return array<string, mixed>
     */
    public function convertPayload(Tenant $tenant, SalesQuotation $sq, SalesOrder $so): array
    {
        return [
            'quotation' => $this->serializeQuotation($tenant, $sq),
            'sales_order' => $this->orderResource->serializeOrder($tenant, $so),
        ];
    }

    /**
     * @param  array<string, mixed>  $result
     * @return array<string, mixed>
     */
    public function whatsappPayload(Tenant $tenant, array $result): array
    {
        return [
            'data' => $this->serializeQuotation($tenant, $result['quotation']),
            'signed_pdf_url' => $result['signed_pdf_url'],
            'expires_at' => $result['expires_at'],
            'whatsapp_url' => $result['whatsapp_url'],
            'message_text' => $result['message_text'],
            'recipient_phone' => $result['recipient_phone'],
            'filename' => $result['filename'],
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function serializeQuotation(Tenant $tenant, SalesQuotation $sq): array
    {
        $sq->loadMissing([
            'branch.businessUnit',
            'customer',
            'creator.roles',
            'lines.product',
        ]);
        $brandPayload = $this->brandResolver->resolveApiPayload($tenant, $sq->branch);

        return [
            'id' => $sq->id,
            'branch_id' => $sq->branch_id,
            ...$brandPayload,
            'customer_id' => $sq->customer_id,
            ...SalesDocumentSupportService::serializeCustomerParty($sq->customer, includeCode: true, includeContact: true),
            'customer_payment_terms_days' => $sq->customer?->payment_terms_days,
            'quotation_number' => $sq->quotation_number,
            'status' => $sq->status,
            'valid_until' => $sq->valid_until?->toDateString(),
            'total_amount' => (float) $sq->total_amount,
            'currency_code' => $sq->currency_code ?? 'IDR',
            'exchange_rate' => (float) ($sq->exchange_rate ?? 1.0),
            'foreign_amount' => (float) ($sq->foreign_amount ?? $sq->total_amount),
            'base_amount' => (float) ($sq->base_amount ?? $sq->total_amount),
            'notes' => $sq->notes,
            'rejection_reason' => $sq->rejection_reason,
            'converted_sales_order_id' => $sq->converted_sales_order_id,
            ...SalesDocumentSupportService::serializeCreatorParty($sq->created_by, $sq->creator, includeRoleLabel: true),
            'creator_signature' => DigitalSignaturePolicy::resolveCreatorSignature($sq->creator_signature, $sq->status, $sq->creator),
            'creator_signed_at' => $sq->creator_signed_at?->toIso8601String(),
            'sent_at' => $sq->sent_at?->toIso8601String(),
            'last_emailed_at' => $sq->last_emailed_at?->toIso8601String(),
            'last_emailed_to' => $sq->last_emailed_to,
            'last_whatsapp_sent_at' => $sq->last_whatsapp_sent_at?->toIso8601String(),
            'last_whatsapp_sent_to' => $sq->last_whatsapp_sent_to,
            'created_at' => $sq->created_at?->toIso8601String(),
            'lines' => $sq->lines->map(static fn ($l): array => [
                'id' => $l->id,
                'product_id' => $l->product_id,
                'sku' => $l->product?->sku,
                'product_name' => $l->product?->name,
                'uom_name' => $l->uom_name,
                'conversion_to_base' => (float) $l->conversion_to_base,
                'qty' => (float) $l->qty,
                'unit_price' => (float) $l->unit_price,
                'discount_amount' => (float) $l->discount_amount,
                'tax_rate' => (float) $l->tax_rate,
                'line_total' => (float) $l->line_total,
            ])->values()->all(),
        ];
    }
}
