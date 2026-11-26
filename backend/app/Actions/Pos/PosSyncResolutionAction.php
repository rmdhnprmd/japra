<?php

declare(strict_types=1);

namespace App\Actions\Pos;

use App\Data\StructuredBlockPayload;
use App\Enums\RuleCode;
use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\OpnameConcurrentOfflineReview;
use App\Models\PosDevice;
use App\Models\PosSyncFailedItem;
use App\Models\PosSyncInbox;
use App\Models\StockOpname;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\Pos\IngestPosOrderService;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\DocumentNumberGenerator;
use App\Services\Sod\SodRuleEngine;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Sync Resolution Center (`pos_sync_failed_items`: Retry with Master Data Sync, Edit Mapping & Re-submit,
 * Discard with Suspense Journal + Ad-hoc Stock Opname, Cover-Shift Escalation to TA)
 * and Concurrent Stock Opname Offline Reviews (`opname_concurrent_offline_reviews`).
 */
final class PosSyncResolutionAction
{
    public function __construct(
        private readonly IngestPosOrderService $ingester,
        private readonly LedgerPostingService $ledger,
        private readonly ApprovalWorkflowService $approvalWorkflow,
        private readonly SodRuleEngine $sodEngine,
        private readonly DocumentNumberGenerator $numberGenerator,
        private readonly SecurityAuditLogger $auditLogger,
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
        if ($item->branch_id !== $branch->id) {
            return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $this->sodEngine->branchContextMismatch($branch->id, $item->branch_id)];
        }

        if (! in_array($item->item_status, ['FAILED_PENDING', 'RESUBMITTED'], true)) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'SYNC_ITEM_ALREADY_RESOLVED',
                'message' => "Sync item {$item->receipt_number} is already {$item->item_status}.",
            ];
        }

        $action = strtoupper((string) $data['resolution_action']);
        $isCoverShiftItem = (bool) ($item->payload['is_cover_shift'] ?? false);

        // PRD 04: If failed tx occurred during BM's Cover Shift, resolution escalates to Tenant Admin
        if ($isCoverShiftItem && ! $actor->isTenantAdmin()) {
            $approval = $this->approvalWorkflow->submit($tenant, $actor, $branch, [
                'subject_type' => 'POS_SYNC_FAILED_COVER_SHIFT',
                'subject_id' => $item->id,
                'subject_reference' => $item->receipt_number,
                'subject_summary' => "Cover-Shift Failed Sync {$item->receipt_number} ({$action})",
                'amount' => (float) ($item->payload['total_amount'] ?? 0),
                'action_payload' => $data,
            ], $ipAddress);

            if (! $approval['ok']) {
                return ['ok' => false, 'status' => $approval['status'], 'block' => $approval['block']];
            }

            /** @var ApprovalItem $apItem */
            $apItem = $approval['item'];
            $apItem->forceFill([
                'tier_level' => 2,
                'status' => 'ESCALATED',
                'rule_code' => RuleCode::SOD_SELF_APPROVAL->value,
            ])->save();

            $item->forceFill([
                'item_status' => 'RESUBMITTED',
                'resolution_action' => $action,
                'approval_item_id' => $apItem->id,
            ])->save();

            return ['ok' => true, 'item' => $item->fresh(), 'approval_item_id' => $apItem->id];
        }

        return $this->applySyncResolution($tenant, $branch, $actor, $item, $action, $data, $ipAddress);
    }

    public function applyApprovedCoverShiftSyncResolution(ApprovalItem $approvalItem, string $outcome, User $taActor): void
    {
        $item = PosSyncFailedItem::query()
            ->where('tenant_id', $approvalItem->tenant_id)
            ->lockForUpdate()
            ->find($approvalItem->subject_id);

        if (! $item instanceof PosSyncFailedItem || $outcome !== 'APPROVED') {
            return;
        }

        $branch = Branch::query()->where('tenant_id', $approvalItem->tenant_id)->findOrFail($item->branch_id);
        $tenant = Tenant::query()->findOrFail($approvalItem->tenant_id);
        $payload = is_array($approvalItem->action_payload) ? $approvalItem->action_payload : [];
        $action = strtoupper((string) ($payload['resolution_action'] ?? $item->resolution_action ?? 'RETRY_MASTER_SYNC'));

        $this->applySyncResolution($tenant, $branch, $taActor, $item, $action, $payload, null);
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

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, item: PosSyncFailedItem, adhoc_opname_id?: ?string}|array{ok: false, status: int, error?: string, message?: string}
     */
    private function applySyncResolution(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        PosSyncFailedItem $item,
        string $action,
        array $data,
        ?string $ipAddress,
    ): array {
        /** @var PosSyncInbox $parentInbox */
        $parentInbox = PosSyncInbox::query()->where('tenant_id', $tenant->id)->findOrFail($item->pos_sync_inbox_id);

        if ($action === 'DISCARD_SUSPENSE') {
            $opnameId = DB::transaction(function () use ($tenant, $branch, $actor, $item, $parentInbox, $data, $ipAddress): string {
                $cashAmount = round((float) ($item->payload['total_amount'] ?? 0), 4);
                $jeId = null;

                if ($cashAmount > 0.0001) {
                    $je = $this->ledger->post(
                        tenantId: $tenant->id,
                        branchId: $branch->id,
                        actorId: $actor->id,
                        sourceType: 'POS_DISCARD_SUSPENSE',
                        sourceId: $item->id,
                        description: "Disputed offline POS suspense ({$item->receipt_number})",
                        lines: [
                            ['coa_code' => SystemCoaCatalog::CASH, 'debit' => $cashAmount, 'memo' => "Cash drawer receipt for discarded {$item->receipt_number}"],
                            ['coa_code' => SystemCoaCatalog::DISPUTED_OFFLINE_SUSPENSE, 'credit' => $cashAmount, 'memo' => 'Disputed Offline POS Transactions / Suspense'],
                        ],
                    );
                    $jeId = $je->id;
                }

                $opname = StockOpname::create([
                    'id' => Uuid::v7()->toRfc4122(),
                    'tenant_id' => $tenant->id,
                    'branch_id' => $branch->id,
                    'opname_number' => $this->numberGenerator->next($tenant->id, 'stock_opnames', 'opname_number', 'OPN'),
                    'status' => 'IN_PROGRESS',
                    'started_at' => now(),
                    'notes' => "Ad-hoc physical stock count for discarded POS receipt {$item->receipt_number}",
                    'created_by' => $actor->id,
                    'is_sample_data' => false,
                ]);

                $item->forceFill([
                    'item_status' => 'DISCARDED_SUSPENSE',
                    'resolution_action' => 'DISCARD_SUSPENSE',
                    'suspense_journal_entry_id' => $jeId,
                    'stock_opname_id' => $opname->id,
                    'resolved_by' => $actor->id,
                    'resolved_at' => now(),
                    'resolution_notes' => $data['notes'] ?? 'Discarded to Disputed Offline Suspense + Ad-hoc Opname',
                ])->save();

                $this->refreshParentInboxIfClean($tenant->id, $parentInbox, $actor->id, 'DISCARD_SUSPENSE', $item->client_generated_uuid);

                $this->auditLogger->logTenantEvent(
                    tenantId: $tenant->id,
                    branchId: $branch->id,
                    actorId: $actor->id,
                    eventType: 'POS_SYNC_ITEM_DISCARDED_SUSPENSE',
                    targetType: 'pos_sync_failed_item',
                    targetId: $item->id,
                    auditMetadata: ['receipt_number' => $item->receipt_number, 'stock_opname_id' => $opname->id],
                    ipAddress: $ipAddress,
                );

                return $opname->id;
            });

            return ['ok' => true, 'item' => $item->fresh(), 'adhoc_opname_id' => $opnameId];
        }

        // RETRY_MASTER_SYNC or EDIT_RESUBMIT
        $orderPayload = is_array($item->payload) ? $item->payload : [];
        if ($action === 'EDIT_RESUBMIT' && ! empty($data['line_mappings']) && is_array($data['line_mappings'])) {
            $lines = (array) ($orderPayload['lines'] ?? []);
            foreach ($data['line_mappings'] as $idx => $mapping) {
                if (isset($lines[$idx]) && is_array($lines[$idx]) && is_array($mapping)) {
                    if (isset($mapping['product_id'])) {
                        $lines[$idx]['product_id'] = (string) $mapping['product_id'];
                    }
                    if (isset($mapping['sku'])) {
                        $lines[$idx]['sku'] = (string) $mapping['sku'];
                    }
                    if (isset($mapping['uom_name'])) {
                        $lines[$idx]['uom_name'] = (string) $mapping['uom_name'];
                    }
                }
            }
            $orderPayload['lines'] = $lines;
        }

        $newBatchKey = Uuid::v7()->toRfc4122();
        $resubmitInbox = PosSyncInbox::create([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $tenant->id,
            'branch_id' => $branch->id,
            'device_id' => $parentInbox->device_id,
            'batch_idempotency_key' => $newBatchKey,
            'payload' => ['orders' => [$orderPayload]],
            'received_at' => now(),
            'status' => 'RECEIVED',
            'audit_metadata' => ['resubmitted_from_failed_item_id' => $item->id],
        ]);

        $this->ingester->processInboxBatch($resubmitInbox);
        $resubmitInbox = $resubmitInbox->fresh();

        if ($resubmitInbox->status !== 'COMMITTED') {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'RESUBMIT_VALIDATION_FAILED',
                'message' => $resubmitInbox->failed_reason ?? 'Edited mapping still failed master data validation.',
            ];
        }

        DB::transaction(function () use ($tenant, $branch, $actor, $item, $parentInbox, $action, $newBatchKey, $data, $ipAddress): void {
            $item->forceFill([
                'item_status' => 'RESOLVED_COMMITTED',
                'resolution_action' => $action,
                'replaced_by_batch_key' => $newBatchKey,
                'resolved_by' => $actor->id,
                'resolved_at' => now(),
                'resolution_notes' => $data['notes'] ?? "Resolved via {$action}",
            ])->save();

            $this->refreshParentInboxIfClean($tenant->id, $parentInbox, $actor->id, $action, $item->client_generated_uuid);

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branch->id,
                actorId: $actor->id,
                eventType: 'POS_SYNC_ITEM_RESOLVED',
                targetType: 'pos_sync_failed_item',
                targetId: $item->id,
                auditMetadata: ['resolution_action' => $action, 'replaced_by_batch_key' => $newBatchKey],
                ipAddress: $ipAddress,
            );
        });

        return ['ok' => true, 'item' => $item->fresh()];
    }

    private function refreshParentInboxIfClean(
        string $tenantId,
        PosSyncInbox $parentInbox,
        string $actorId,
        string $action,
        string $resolvedClientUuid,
    ): void {
        $meta = is_array($parentInbox->audit_metadata) ? $parentInbox->audit_metadata : [];
        $resolved = array_values(array_unique(array_merge((array) ($meta['resolved_client_uuids'] ?? []), [$resolvedClientUuid])));
        $meta['resolved_client_uuids'] = $resolved;

        $remainingPending = PosSyncFailedItem::query()
            ->where('tenant_id', $tenantId)
            ->where('pos_sync_inbox_id', $parentInbox->id)
            ->whereIn('item_status', ['FAILED_PENDING', 'RESUBMITTED'])
            ->count();

        $parentInbox->forceFill([
            'status' => $remainingPending === 0 ? 'RESOLVED' : $parentInbox->status,
            'resolution_action' => $remainingPending === 0 ? ($parentInbox->resolution_action ? 'MIXED_ITEM_RESOLUTION' : $action) : $parentInbox->resolution_action,
            'resolved_by' => $remainingPending === 0 ? $actorId : $parentInbox->resolved_by,
            'resolved_at' => $remainingPending === 0 ? now() : $parentInbox->resolved_at,
            'audit_metadata' => $meta,
        ])->save();

        $branchPending = PosSyncFailedItem::query()
            ->where('tenant_id', $tenantId)
            ->where('branch_id', $parentInbox->branch_id)
            ->whereIn('item_status', ['FAILED_PENDING', 'RESUBMITTED'])
            ->count();

        PosDevice::query()
            ->where('tenant_id', $tenantId)
            ->where('id', $parentInbox->device_id)
            ->update(['pending_queue_count' => $branchPending]);
    }
}
