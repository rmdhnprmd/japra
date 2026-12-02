<?php

declare(strict_types=1);

namespace App\Actions\Pos;

use App\Data\StructuredBlockPayload;
use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\OpnameConcurrentOfflineReview;
use App\Models\PosSyncFailedItem;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Pos\OpnameConcurrentReviewService;
use App\Services\Pos\PosSyncFailedItemService;

/**
 * Sync Resolution Center (`pos_sync_failed_items`: Retry with Master Data Sync, Edit Mapping & Re-submit,
 * Discard with Suspense Journal + Ad-hoc Stock Opname, Cover-Shift Escalation to TA)
 * and Concurrent Stock Opname Offline Reviews (`opname_concurrent_offline_reviews`).
 */
final class PosSyncResolutionAction
{
    public function __construct(
        private readonly PosSyncFailedItemService $failedItemService,
        private readonly OpnameConcurrentReviewService $concurrentReviewService,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, item: PosSyncFailedItem, approval_item_id?: ?string, adhoc_opname_id?: ?string}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function resolveFailedItem(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        PosSyncFailedItem $item,
        array $data,
        ?string $ipAddress = null,
    ): array {
        return $this->failedItemService->resolve($tenant, $branch, $actor, $item, $data, $ipAddress);
    }

    public function applyApprovedCoverShiftSyncResolution(ApprovalItem $approvalItem, string $outcome, User $taActor): void
    {
        $this->failedItemService->applyApprovedCoverShift($approvalItem, $outcome, $taActor);
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, review: OpnameConcurrentOfflineReview}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function resolveConcurrentOpnameReview(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        OpnameConcurrentOfflineReview $review,
        array $data,
        ?string $ipAddress = null,
    ): array {
        return $this->concurrentReviewService->resolve($tenant, $branch, $actor, $review, $data, $ipAddress);
    }
}
