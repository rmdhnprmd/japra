<?php

declare(strict_types=1);

namespace App\Services\Pos;

use App\Models\Branch;
use App\Models\OpnameConcurrentOfflineReview;
use App\Models\PosOrderAnomalyAudit;
use App\Models\QuarantinedOfflineBatch;
use App\Models\Tenant;
use Illuminate\Database\Eloquent\Collection;

final class PosResolutionQueryService
{
    /** @return Collection<int, PosOrderAnomalyAudit> */
    public function listAnomalies(Tenant $tenant, ?Branch $branch): Collection
    {
        return PosOrderAnomalyAudit::query()
            ->with(['branch:id,code,name', 'order:id,receipt_number,total_amount,payment_method', 'cashier:id,full_name,staff_id', 'resolver:id,full_name'])
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->orderByDesc('created_at')
            ->limit(100)
            ->get();
    }

    /** @return Collection<int, OpnameConcurrentOfflineReview> */
    public function listOpnameReviews(Tenant $tenant, ?Branch $branch): Collection
    {
        return OpnameConcurrentOfflineReview::query()
            ->with(['branch:id,code,name', 'opname:id,opname_number', 'product:id,sku,name,base_uom', 'order:id,receipt_number'])
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->orderByDesc('created_at')
            ->limit(100)
            ->get();
    }

    /** @return Collection<int, QuarantinedOfflineBatch> */
    public function listQuarantinedBatches(Tenant $tenant, ?Branch $branch): Collection
    {
        return QuarantinedOfflineBatch::query()
            ->with(['branch:id,code,name', 'device:id,device_name,status', 'items'])
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->orderByDesc('created_at')
            ->limit(50)
            ->get();
    }
}
