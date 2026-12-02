<?php

declare(strict_types=1);

namespace App\Services\Pos;

use App\Models\Branch;
use App\Models\PosSyncFailedItem;
use App\Models\PosSyncInbox;
use App\Models\StockOpname;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\DocumentNumberGenerator;
use Illuminate\Support\Facades\DB;
use Symfony\Component\Uid\Uuid;

/**
 * Discards a failed offline POS sync item into Disputed Offline Suspense and opens an ad-hoc Stock Opname.
 */
final class PosSyncDiscardService
{
    public function __construct(
        private readonly LedgerPostingService $ledger,
        private readonly DocumentNumberGenerator $numberGenerator,
        private readonly SecurityAuditLogger $auditLogger,
        private readonly PosSyncInboxRefresher $inboxRefresher,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, item: PosSyncFailedItem, adhoc_opname_id: string}
     */
    public function discardToSuspense(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        PosSyncFailedItem $item,
        PosSyncInbox $parentInbox,
        array $data,
        ?string $ipAddress,
    ): array {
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

            $this->inboxRefresher->refreshIfClean($tenant->id, $parentInbox, $actor->id, 'DISCARD_SUSPENSE', $item->client_generated_uuid);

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
}
