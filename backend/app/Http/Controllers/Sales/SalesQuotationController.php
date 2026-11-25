<?php

declare(strict_types=1);

namespace App\Http\Controllers\Sales;

use App\Actions\Sales\ManageSalesQuotationAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Sales\StoreSalesQuotationRequest;
use App\Http\Requests\Sales\UpdateSalesQuotationRequest;
use App\Models\Branch;
use App\Models\SalesQuotation;
use App\Services\Rbac\OperationalAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class SalesQuotationController extends Controller
{
    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly ManageSalesQuotationAction $manageQuotation,
    ) {}

    public function index(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['sales.view', 'sales.create_order'],
            requestedBranchId: $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            isMutation: false,
            requireBranch: false,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'sales_quotation');
        }

        $branch = $auth['branch'];
        $quotations = SalesQuotation::query()
            ->with(['branch:id,code,name', 'customer:id,code,name', 'creator:id,full_name', 'lines.product:id,sku,name,base_uom'])
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->orderByDesc('created_at')
            ->limit(150)
            ->get();

        return response()->json([
            'data' => $quotations->map(static fn (SalesQuotation $sq): array => [
                'id' => $sq->id,
                'branch_id' => $sq->branch_id,
                'branch_name' => $sq->branch?->name,
                'customer_id' => $sq->customer_id,
                'customer_code' => $sq->customer?->code,
                'customer_name' => $sq->customer?->name,
                'quotation_number' => $sq->quotation_number,
                'status' => $sq->status,
                'valid_until' => $sq->valid_until?->toDateString(),
                'total_amount' => (float) $sq->total_amount,
                'notes' => $sq->notes,
                'rejection_reason' => $sq->rejection_reason,
                'converted_sales_order_id' => $sq->converted_sales_order_id,
                'created_by_name' => $sq->creator?->full_name,
                'sent_at' => $sq->sent_at?->toIso8601String(),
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
            ])->values()->all(),
        ]);
    }

    public function store(StoreSalesQuotationRequest $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $data = $request->validated();

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['sales.create_order'],
            requestedBranchId: isset($data['branch_id']) ? (string) $data['branch_id'] : null,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'sales_quotation');
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $result = $this->manageQuotation->create($tenant, $branch, $actor, $data, $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'sales_quotation');
        }

        return response()->json(['data' => $result['quotation']], Response::HTTP_CREATED);
    }

    public function update(UpdateSalesQuotationRequest $request, string $quotationId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $sq = SalesQuotation::query()->where('tenant_id', $tenant->id)->find($quotationId);
        if (! $sq instanceof SalesQuotation) {
            return response()->json(['error' => 'QUOTATION_NOT_FOUND', 'message' => 'Sales Quotation not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['sales.create_order'],
            requestedBranchId: $sq->branch_id,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'sales_quotation', $sq->id);
        }

        $result = $this->manageQuotation->update($tenant, $actor, $sq, $request->validated(), $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'sales_quotation', $sq->id);
        }

        return response()->json(['data' => $result['quotation']]);
    }

    public function convert(Request $request, string $quotationId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $sq = SalesQuotation::query()->where('tenant_id', $tenant->id)->find($quotationId);
        if (! $sq instanceof SalesQuotation) {
            return response()->json(['error' => 'QUOTATION_NOT_FOUND', 'message' => 'Sales Quotation not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['sales.create_order'],
            requestedBranchId: $sq->branch_id,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'sales_quotation', $sq->id);
        }

        $paymentTerms = strtoupper((string) $request->input('payment_terms_type', 'CASH'));
        if (! in_array($paymentTerms, ['CASH', 'CREDIT'], true)) {
            $paymentTerms = 'CASH';
        }

        $result = $this->manageQuotation->convertToSalesOrder($tenant, $actor, $sq, $paymentTerms, $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'sales_quotation', $sq->id);
        }

        return response()->json([
            'quotation' => $result['quotation'],
            'sales_order' => $result['sales_order'],
        ], Response::HTTP_CREATED);
    }
}
