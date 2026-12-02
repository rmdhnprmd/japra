<?php

declare(strict_types=1);

namespace App\Services\Pos;

use App\Data\StructuredBlockPayload;
use App\Models\Branch;
use App\Models\OpnameConcurrentOfflineReview;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\SecurityAuditLogger;
use App\Services\Sod\SodRuleEngine;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Resolves Concurrent Stock Opname Offline Reviews (`opname_concurrent_offline_reviews`).
 */
final class OpnameConcurrentReviewService
{
    public function __construct(
        private readonly LedgerPostingService $ledger,
        private readonly SodRuleEngine $sodEngine,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, review: OpnameConcurrentOfflineReview}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function resolve(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        OpnameConcurrentOfflineReview $review,
        array $data,
        ?string $ipAddress = null,
    ): array {
        if ($review->branch_id !== $branch->id) {
            return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $this->sodEngine->branchContextMismatch($branch->id, $review->branch_id)];
        }

        if ($review->status !== 'PENDING_REVIEW') {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'REVIEW_ALREADY_RESOLVED', 'message' => 'Concurrent opname review is already resolved.'];
        }

        $decision = strtoupper((string) $data['decision']);
        $notes = trim((string) ($data['notes'] ?? ''));

        DB::transaction(function () use ($tenant, $branch, $actor, $review, $decision, $notes, $ipAddress): void {
            $jeId = null;

            if ($decision === 'ADJUSTMENT_POSTED') {
                $avgCost = (float) (DB::table('branch_product_stocks')
                    ->where('tenant_id', $tenant->id)
                    ->where('branch_id', $branch->id)
                    ->where('product_id', $review->product_id)
                    ->value('avg_unit_cost') ?? 0);

                $value = round(abs((float) $review->offline_qty_delta) * $avgCost, 4);
                if ($value > 0.0001) {
                    $je = $this->ledger->post(
                        tenantId: $tenant->id,
                        branchId: $branch->id,
                        actorId: $actor->id,
                        sourceType: 'OPNAME_CONCURRENT_OFFLINE',
                        sourceId: $review->id,
                        description: "Concurrent offline POS sale vs opname baseline adjustment ({$review->id})",
                        lines: [
                            ['coa_code' => SystemCoaCatalog::INVENTORY_SHRINKAGE, 'debit' => $value, 'memo' => 'Reconcile concurrent offline POS vs opname count'],
                            ['coa_code' => SystemCoaCatalog::INVENTORY, 'credit' => $value, 'memo' => 'Adjust inventory valuation for concurrent offline sale'],
                        ],
                    );
                    $jeId = $je->id;
                }
            }

            $review->forceFill([
                'status' => $decision,
                'adjustment_journal_entry_id' => $jeId,
                'resolved_by' => $actor->id,
                'resolved_at' => now(),
                'resolution_notes' => $notes !== '' ? $notes : null,
            ])->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branch->id,
                actorId: $actor->id,
                eventType: 'OPNAME_CONCURRENT_OFFLINE_RESOLVED',
                targetType: 'opname_concurrent_offline_review',
                targetId: $review->id,
                auditMetadata: ['decision' => $decision, 'journal_entry_id' => $jeId],
                ipAddress: $ipAddress,
            );
        });

        return ['ok' => true, 'review' => $review->fresh('product')];
    }
}
