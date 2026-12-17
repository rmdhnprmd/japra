<?php

declare(strict_types=1);

namespace App\Http\Resources\Inventory;

use App\Models\Branch;
use App\Models\BranchTransfer;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Inventory\InventoryDocumentTraceService;
use Illuminate\Http\Request;

final class BranchTransferResource
{
    public function __construct(
        private readonly InventoryDocumentTraceService $traceService,
    ) {}

    /** @return list<string> */
    public static function listRelations(): array
    {
        return [
            'originBranch:id,code,name,business_unit_id',
            'destinationBranch:id,code,name,business_unit_id',
            'creator:id,full_name',
            'dispatcher:id,full_name',
            'receiver:id,full_name',
            'lines.product:id,sku,name,base_uom',
            'lines.batch:id,batch_number,expiry_date',
            'lines.bin:id,bin_code,name',
            'lines.destinationBin:id,bin_code,name',
        ];
    }

    /** @return list<string> */
    public static function detailRelations(): array
    {
        return [
            'originBranch:id,code,name,business_unit_id,timezone',
            'originBranch.businessUnit:id,name,unit_type',
            'destinationBranch:id,code,name,business_unit_id,timezone',
            'destinationBranch.businessUnit:id,name,unit_type',
            'creator:id,full_name,avatar_data_url',
            'dispatcher:id,full_name,avatar_data_url',
            'receiver:id,full_name,avatar_data_url',
            'resolver:id,full_name,avatar_data_url',
            'lines.product:id,sku,name,base_uom',
            'lines.batch:id,batch_number,expiry_date',
            'lines.bin:id,bin_code,name',
            'lines.destinationBin:id,bin_code,name',
        ];
    }

    /** @return array<string, mixed> */
    public function indexPayload(Tenant $tenant, ?Branch $branch): array
    {
        $transfers = BranchTransfer::query()
            ->with(self::listRelations())
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static function ($q) use ($branch): void {
                $q->where(static function ($sub) use ($branch): void {
                    $sub->where('origin_branch_id', $branch->id)
                        ->orWhere('destination_branch_id', $branch->id);
                });
            })
            ->orderByDesc('created_at')
            ->limit(100)
            ->get();

        $destinationBranches = Branch::query()
            ->with('businessUnit:id,name,unit_type')
            ->where('tenant_id', $tenant->id)
            ->where('status', 'ACTIVE')
            ->orderBy('name')
            ->get()
            ->map(static fn (Branch $b): array => [
                'id' => $b->id,
                'code' => $b->code,
                'name' => $b->name,
                'unit_name' => $b->businessUnit?->name ?? 'Unit',
                'unit_type' => $b->businessUnit?->unit_type,
            ])
            ->values()
            ->all();

        return [
            'destination_branches' => $destinationBranches,
            'data' => $transfers->map(fn (BranchTransfer $t): array => $this->formatTransfer($t))->values()->all(),
        ];
    }

    /** @return list<array<string, mixed>> */
    public function exportRows(Request $request, Tenant $tenant, ?Branch $branch): array
    {
        $status = strtoupper(trim((string) $request->query('status', '')));
        $q = trim((string) $request->query('q', ''));

        $transfers = BranchTransfer::query()
            ->with(self::listRelations())
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static function ($query) use ($branch): void {
                $query->where(static function ($sub) use ($branch): void {
                    $sub->where('origin_branch_id', $branch->id)
                        ->orWhere('destination_branch_id', $branch->id);
                });
            })
            ->when($status !== '' && $status !== 'ALL', static function ($query) use ($status): void {
                if ($status === 'EXCEPTION') {
                    $query->whereIn('status', ['SHORTAGE_ESCALATED', 'OVER_RECEIVED']);
                } else {
                    $query->where('status', $status);
                }
            })
            ->when($q !== '', static function ($query) use ($q): void {
                $pattern = '%'.addcslashes($q, '%_\\').'%';
                $query->where(static function ($sub) use ($pattern): void {
                    $sub->where('transfer_number', 'ilike', $pattern)
                        ->orWhere('transfer_scope', 'ilike', $pattern)
                        ->orWhere('notes', 'ilike', $pattern)
                        ->orWhereHas('originBranch', static fn ($b) => $b->where('name', 'ilike', $pattern)->orWhere('code', 'ilike', $pattern))
                        ->orWhereHas('destinationBranch', static fn ($b) => $b->where('name', 'ilike', $pattern)->orWhere('code', 'ilike', $pattern))
                        ->orWhereHas('lines.product', static fn ($p) => $p->where('sku', 'ilike', $pattern)->orWhere('name', 'ilike', $pattern));
                });
            })
            ->orderByDesc('created_at')
            ->limit(5000)
            ->get();

        return $transfers->map(fn (BranchTransfer $t): array => $this->formatTransfer($t))->values()->all();
    }

    /** @return array<string, mixed> */
    public function detailPayload(BranchTransfer $transfer, ?User $actor = null): array
    {
        return [
            'data' => $this->formatTransfer($transfer, true, $actor),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function formatTransfer(BranchTransfer $t, bool $includeDetail = false, ?User $actor = null): array
    {
        $payload = [
            'id' => $t->id,
            'transfer_number' => $t->transfer_number,
            'transfer_scope' => $t->transfer_scope,
            'status' => $t->status,
            'origin_branch_id' => $t->origin_branch_id,
            'origin_branch_name' => $t->originBranch?->name,
            'destination_branch_id' => $t->destination_branch_id,
            'destination_branch_name' => $t->destinationBranch?->name,
            'bap_attachment_key' => $t->bap_attachment_key,
            'notes' => $t->notes,
            'shortage_resolution' => $t->shortage_resolution,
            'over_receive_resolution' => $t->over_receive_resolution,
            'resolution_notes' => $t->resolution_notes,
            'dispatched_by_id' => $t->dispatched_by,
            'dispatched_by_name' => $t->dispatcher?->full_name,
            'received_by_name' => $t->receiver?->full_name,
            'dispatched_at' => $t->dispatched_at?->toIso8601String(),
            'received_at' => $t->received_at?->toIso8601String(),
            'created_at' => $t->created_at?->toIso8601String(),
            'lines' => $t->lines->map(static function ($l) use ($includeDetail): array {
                $line = [
                    'id' => $l->id,
                    'product_id' => $l->product_id,
                    'sku' => $l->product?->sku,
                    'product_name' => $l->product?->name,
                    'base_uom' => $l->product?->base_uom,
                    'batch_id' => $l->batch_id,
                    'batch_number' => $l->batch_number ?? $l->batch?->batch_number,
                    'expiry_date' => $l->expiry_date ?? $l->batch?->expiry_date?->toDateString(),
                    'bin_id' => $l->bin_id,
                    'bin_code' => $l->bin?->bin_code,
                    'destination_bin_id' => $l->destination_bin_id,
                    'destination_bin_code' => $l->destinationBin?->bin_code,
                    'requested_qty' => (float) $l->requested_qty,
                    'dispatched_qty' => (float) $l->dispatched_qty,
                    'received_qty' => (float) $l->received_qty,
                    'unit_cost_snapshot' => (float) $l->unit_cost_snapshot,
                ];
                if ($includeDetail) {
                    $line['notes'] = $l->notes;
                }

                return $line;
            })->values()->all(),
        ];

        if ($includeDetail) {
            $payload['origin_branch_code'] = $t->originBranch?->code;
            $payload['origin_unit_name'] = $t->originBranch?->businessUnit?->name;
            $payload['destination_branch_code'] = $t->destinationBranch?->code;
            $payload['destination_unit_name'] = $t->destinationBranch?->businessUnit?->name;
            $payload['created_by_name'] = $t->creator?->full_name;
            $payload['resolved_by_name'] = $t->resolver?->full_name;
            $payload['resolved_at'] = $t->resolved_at?->toIso8601String();
            $payload['trace'] = $this->traceService->forBranchTransfer($t, $actor);
        }

        return $payload;
    }
}
