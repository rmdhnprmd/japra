<?php

declare(strict_types=1);

namespace App\Http\Controllers\Purchasing;

use App\Actions\Purchasing\ManageLandedCostAction;
use App\Actions\Purchasing\PostLandedCostAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Purchasing\StoreLandedCostRequest;
use App\Models\Branch;
use App\Models\LandedCostAllocation;
use App\Models\LandedCostVoucher;
use App\Models\Tenant;
use App\Services\Rbac\OperationalAccessGuard;
use App\Services\Shared\Pagination\OffsetPaginator;
use App\Services\Shared\Pagination\PageRequest;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class LandedCostController extends Controller
{
    private const VIEW_PERMS = ['purchasing.view', 'purchasing.create_po', 'purchasing.receive_grn', 'purchasing.verify_3way', 'finance.view', 'inventory.view'];

    private const WRITE_PERMS = ['purchasing.create_po', 'purchasing.verify_3way', 'finance.journal_create'];

    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly ManageLandedCostAction $manageAction,
        private readonly PostLandedCostAction $postAction,
        private readonly OffsetPaginator $paginator,
    ) {}

    public function index(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: self::VIEW_PERMS,
            requestedBranchId: $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            isMutation: false,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'landed_cost_voucher');
        }

        /** @var ?Branch $branch */
        $branch = $auth['branch'];
        $status = $request->query('status') ? strtoupper(trim((string) $request->query('status'))) : null;
        $q = trim((string) $request->query('q', ''));

        $query = LandedCostVoucher::query()
            ->with([
                'branch:id,code,name',
                'goodsReceivedNotes:id,grn_number,received_at',
                'expenseCoa:id,code,name',
                'supplierBill:id,bill_number',
                'journalEntry:id,journal_number',
                'creator:id,full_name',
                'poster:id,full_name',
            ])
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($qb) => $qb->where('branch_id', $branch->id))
            ->when($status !== null && $status !== '' && $status !== 'ALL', static fn ($qb) => $qb->where('status', $status))
            ->when($q !== '', static function ($qb) use ($q): void {
                $like = '%'.addcslashes($q, '%_\\').'%';
                $qb->where(static function ($sub) use ($like): void {
                    $sub->where('voucher_number', 'ilike', $like)
                        ->orWhere('notes', 'ilike', $like);
                });
            })
            ->orderByDesc('voucher_date')
            ->orderByDesc('created_at');

        $page = $this->paginator->paginate($query, PageRequest::fromRequest($request));

        return response()->json([
            'data' => collect($page->items())->map(fn (LandedCostVoucher $v): array => $this->formatVoucher($v))->values()->all(),
            'pagination' => $this->paginator->formatMeta($page),
        ]);
    }

    public function show(Request $request, string $voucherId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $voucher = LandedCostVoucher::query()
            ->with([
                'branch:id,code,name',
                'goodsReceivedNotes:id,grn_number,purchase_order_id,received_at',
                'goodsReceivedNotes.lines.product:id,sku,name,base_uom,unit_weight_kg',
                'allocations.product:id,sku,name,base_uom',
                'allocations.goodsReceivedNote:id,grn_number',
                'expenseCoa:id,code,name',
                'supplierBill:id,bill_number',
                'journalEntry:id,journal_number,posting_date',
                'creator:id,full_name',
                'poster:id,full_name',
            ])
            ->where('tenant_id', $tenant->id)
            ->find($voucherId);

        if (! $voucher instanceof LandedCostVoucher) {
            return response()->json(['error' => 'LANDED_COST_NOT_FOUND', 'message' => 'Landed Cost Voucher not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize($tenant, $actor, self::VIEW_PERMS, $voucher->branch_id, false, false);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'landed_cost_voucher', $voucher->id);
        }

        return response()->json(['data' => $this->formatVoucher($voucher, includeAllocations: true)]);
    }

    public function store(StoreLandedCostRequest $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $data = $request->validated();
        $auth = $this->accessGuard->authorize($tenant, $actor, self::WRITE_PERMS, isset($data['branch_id']) ? (string) $data['branch_id'] : null, true, true);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'landed_cost_voucher');
        }
        /** @var Branch $branch */
        $branch = $auth['branch'];

        $result = $this->manageAction->create($tenant, $branch, $actor, $data, $request->ip());

        return $result['ok']
            ? response()->json(['data' => $this->formatVoucher($result['voucher'], includeAllocations: true)], Response::HTTP_CREATED)
            : $this->respondFailure($result, $request, $actor, 'landed_cost_voucher');
    }

    public function post(Request $request, string $voucherId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $voucher = LandedCostVoucher::query()->where('tenant_id', $tenant->id)->find($voucherId);
        if (! $voucher instanceof LandedCostVoucher) {
            return response()->json(['error' => 'LANDED_COST_NOT_FOUND', 'message' => 'Landed Cost Voucher not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize($tenant, $actor, self::WRITE_PERMS, $voucher->branch_id, true, true);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'landed_cost_voucher', $voucher->id);
        }

        $validated = $request->validate([
            'line_weights' => ['nullable', 'array'],
            'line_weights.*' => ['numeric', 'min:0'],
        ]);

        $weights = [];
        foreach (($validated['line_weights'] ?? []) as $lineId => $weight) {
            $weights[(string) $lineId] = (float) $weight;
        }

        $result = $this->postAction->execute($tenant, $actor, $voucher, $weights, $request->ip());

        return $result['ok']
            ? response()->json(['data' => $this->formatVoucher($result['voucher'], includeAllocations: true)])
            : $this->respondFailure($result, $request, $actor, 'landed_cost_voucher', $voucher->id);
    }

    public function cancel(Request $request, string $voucherId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $voucher = LandedCostVoucher::query()->where('tenant_id', $tenant->id)->find($voucherId);
        if (! $voucher instanceof LandedCostVoucher) {
            return response()->json(['error' => 'LANDED_COST_NOT_FOUND', 'message' => 'Landed Cost Voucher not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize($tenant, $actor, self::WRITE_PERMS, $voucher->branch_id, true, true);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'landed_cost_voucher', $voucher->id);
        }

        $result = $this->manageAction->cancel($tenant, $actor, $voucher, $request->ip());

        return $result['ok']
            ? response()->json(['data' => $this->formatVoucher($result['voucher'])])
            : $this->respondFailure($result, $request, $actor, 'landed_cost_voucher', $voucher->id);
    }

    /** @return array<string, mixed> */
    private function formatVoucher(LandedCostVoucher $v, bool $includeAllocations = false): array
    {
        $payload = [
            'id' => $v->id,
            'branch_id' => $v->branch_id,
            'branch_code' => $v->branch?->code,
            'branch_name' => $v->branch?->name,
            'voucher_number' => $v->voucher_number,
            'voucher_date' => $v->voucher_date?->toDateString(),
            'status' => $v->status,
            'allocation_method' => $v->allocation_method,
            'supplier_bill_id' => $v->supplier_bill_id,
            'bill_number' => $v->supplierBill?->bill_number,
            'expense_coa_id' => $v->expense_coa_id,
            'expense_coa_code' => $v->expenseCoa?->code,
            'expense_coa_name' => $v->expenseCoa?->name,
            'currency_code' => $v->currency_code ?? 'IDR',
            'exchange_rate' => (float) ($v->exchange_rate ?? 1.0),
            'foreign_total_cost' => (float) $v->foreign_total_cost,
            'total_cost' => (float) $v->total_cost,
            'cost_center_id' => $v->cost_center_id,
            'department_id' => $v->department_id,
            'project_id' => $v->project_id,
            'cost_components' => $v->cost_components_json ?? [],
            'notes' => $v->notes,
            'journal_entry_id' => $v->journal_entry_id,
            'journal_number' => $v->journalEntry?->journal_number,
            'created_by_name' => $v->creator?->full_name,
            'posted_by_name' => $v->poster?->full_name,
            'posted_at' => $v->posted_at?->toIso8601String(),
            'created_at' => $v->created_at?->toIso8601String(),
            'grns' => $v->goodsReceivedNotes->map(static fn ($g): array => [
                'id' => $g->id,
                'grn_number' => $g->grn_number,
                'received_at' => $g->received_at?->toIso8601String(),
            ])->values()->all(),
        ];

        if ($includeAllocations) {
            $payload['allocations'] = $v->allocations->map(static fn (LandedCostAllocation $a): array => [
                'id' => $a->id,
                'goods_received_note_id' => $a->goods_received_note_id,
                'grn_number' => $a->goodsReceivedNote?->grn_number,
                'goods_received_note_line_id' => $a->goods_received_note_line_id,
                'product_id' => $a->product_id,
                'sku' => $a->product?->sku,
                'product_name' => $a->product?->name,
                'base_uom' => $a->product?->base_uom,
                'base_qty' => (float) $a->base_qty,
                'remaining_qty' => (float) $a->remaining_qty,
                'sold_qty' => (float) $a->sold_qty,
                'weight_basis' => (float) $a->weight_basis,
                'value_basis' => (float) $a->value_basis,
                'allocated_cost' => (float) $a->allocated_cost,
                'inventory_capitalized_amount' => (float) $a->inventory_capitalized_amount,
                'cogs_adjustment_amount' => (float) $a->cogs_adjustment_amount,
                'variance_amount' => (float) $a->variance_amount,
                'unit_cost_increment' => (float) $a->unit_cost_increment,
            ])->values()->all();
        }

        return $payload;
    }
}
