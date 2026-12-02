<?php

declare(strict_types=1);

namespace App\Services\Pos;

use App\Models\Branch;
use App\Models\PosQuarantinedItem;
use App\Models\QuarantinedOfflineBatch;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * Executes approved/authorized quarantine batch reconciliation decisions against the active ledger or write-off.
 */
final class PosQuarantineDecisionExecutor
{
    public function __construct(
        private readonly LedgerPostingService $ledger,
        private readonly PosStockAndLedgerHelper $helper,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     */
    public function execute(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        QuarantinedOfflineBatch $batch,
        string $decision,
        array $data,
        ?string $ipAddress,
    ): void {
        DB::transaction(function () use ($tenant, $branch, $actor, $batch, $decision, $data, $ipAddress): void {
            $items = PosQuarantinedItem::query()
                ->where('tenant_id', $tenant->id)
                ->where('quarantined_batch_ref_id', $batch->id)
                ->get();

            $jeId = null;
            if (in_array($decision, ['FORCE_COMMIT_TO_ACTIVE_LEDGER', 'RECONCILE_WITH_ADJUSTMENT'], true)) {
                foreach ($items as $qi) {
                    if ($qi->pos_order_id !== null) {
                        continue;
                    }
                    $jeId = $this->commitQuarantinedItem($tenant, $branch, $actor, $batch, $qi) ?? $jeId;
                    $qi->forceFill(['status' => $decision])->save();
                }
            } else {
                $amt = round((float) $batch->total_amount, 4);
                if ($amt > 0.0001) {
                    $je = $this->ledger->post(
                        tenantId: $tenant->id,
                        branchId: $branch->id,
                        actorId: $actor->id,
                        sourceType: 'POS_QUARANTINE_WRITE_OFF',
                        sourceId: $batch->id,
                        description: "Write off rejected quarantined POS batch ({$batch->quarantine_batch_id})",
                        lines: [
                            ['coa_code' => SystemCoaCatalog::CASH_SHORTAGE_EXPENSE, 'debit' => $amt, 'memo' => 'Write-off quarantined offline POS batch'],
                            ['coa_code' => SystemCoaCatalog::POS_DEVICE_LOSS_SUSPENSE, 'credit' => $amt, 'memo' => 'Clear POS device loss / suspense'],
                        ],
                    );
                    $jeId = $je->id;
                }
                foreach ($items as $qi) {
                    $qi->forceFill(['status' => $decision])->save();
                }
            }

            $batch->forceFill([
                'status' => $decision,
                'reconciliation_journal_entry_id' => $jeId,
                'resolved_by' => $actor->id,
                'resolved_at' => now(),
                'notes' => $data['notes'] ?? $batch->notes,
            ])->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branch->id,
                actorId: $actor->id,
                eventType: 'POS_QUARANTINE_RECONCILED',
                targetType: 'quarantined_offline_batch',
                targetId: $batch->id,
                auditMetadata: ['decision' => $decision, 'receipt_count' => $batch->receipt_count],
                ipAddress: $ipAddress,
            );
        });
    }

    private function commitQuarantinedItem(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        QuarantinedOfflineBatch $batch,
        PosQuarantinedItem $qi,
    ): ?string {
        $rawOrder = is_array($qi->payload) ? $qi->payload : [];
        $resolvedLines = [];
        foreach ((array) ($rawOrder['lines'] ?? []) as $rl) {
            $res = $this->helper->resolveProductAndUom($tenant->id, (array) $rl);
            if ($res['ok']) {
                $resolvedLines[] = [
                    'product' => $res['product'],
                    'uom_name' => $res['uom_name'],
                    'conversion' => $res['conversion'],
                    'qty' => (float) $rl['qty'],
                    'unit_price_snapshot' => (float) ($rl['unit_price_snapshot'] ?? $res['product']->default_sell_price),
                    'tax_rate_snapshot' => (float) ($rl['tax_rate_snapshot'] ?? $res['product']->tax_rate),
                    'discount_amount' => (float) ($rl['discount_amount'] ?? 0),
                    'line_total' => (float) ($rl['line_total'] ?? 0),
                ];
            }
        }

        if ($resolvedLines === []) {
            return null;
        }

        $shiftId = (string) ($rawOrder['pos_shift_id'] ?? DB::table('pos_shifts')->where('tenant_id', $tenant->id)->where('branch_id', $branch->id)->value('id'));
        if ($shiftId === '') {
            return null;
        }

        $commit = $this->helper->commitImmutableOrder(
            tenantId: $tenant->id,
            branch: $branch,
            shiftId: $shiftId,
            deviceId: $batch->device_id,
            actorId: $actor->id,
            resolvedLines: $resolvedLines,
            orderMeta: [
                'client_generated_uuid' => $qi->client_generated_uuid,
                'receipt_number' => $qi->receipt_number ?: 'QRN-'.substr($qi->client_generated_uuid, 0, 8),
                'payment_method' => (string) ($rawOrder['payment_method'] ?? 'CASH'),
                'subtotal_amount' => (float) ($rawOrder['subtotal_amount'] ?? 0),
                'discount_amount' => (float) ($rawOrder['discount_amount'] ?? 0),
                'tax_amount' => (float) ($rawOrder['tax_amount'] ?? 0),
                'service_charge_amount' => (float) ($rawOrder['service_charge_amount'] ?? 0),
                'total_amount' => (float) ($rawOrder['total_amount'] ?? 0),
                'transaction_timestamp' => Carbon::parse((string) ($rawOrder['transaction_timestamp'] ?? now())),
            ],
        );
        $qi->forceFill(['pos_order_id' => $commit['order']->id])->save();

        return $commit['journal']->id;
    }
}
