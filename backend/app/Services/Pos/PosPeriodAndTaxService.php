<?php

declare(strict_types=1);

namespace App\Services\Pos;

use App\Enums\SecurityAuditEventType;
use App\Models\AccountingPeriod;
use App\Models\TaxAmendmentRecord;
use App\Services\SecurityAuditLogger;
use Carbon\CarbonInterface;
use Illuminate\Support\Facades\DB;
use Symfony\Component\Uid\Uuid;

/**
 * Handles accounting period resolution, retroactive SPT tax amendment tagging, and concurrent Stock Opname flagging.
 */
final class PosPeriodAndTaxService
{
    public function __construct(
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * Resolves an open posting date in the branch's current calendar month when the transaction
     * timestamp falls inside a LOCKED prior accounting period.
     */
    public function resolvePostingDate(
        string $tenantId,
        string $branchId,
        CarbonInterface $txTimestamp,
    ): array {
        $txYm = $txTimestamp->format('Y-m');
        $period = AccountingPeriod::query()
            ->where('tenant_id', $tenantId)
            ->where('branch_id', $branchId)
            ->where('period_year_month', $txYm)
            ->first();

        if (! $period instanceof AccountingPeriod || in_array($period->status, ['OPEN', 'REOPENED_48H'], true)) {
            return ['posting_date' => $txTimestamp, 'locked_period_ym' => null];
        }

        return ['posting_date' => now(), 'locked_period_ym' => $txYm];
    }

    /**
     * Records SPT Pembetulan after the immutable pos_orders row exists (so FK pos_order_id succeeds).
     */
    public function recordTaxAmendmentIfLockedPeriod(
        string $tenantId,
        string $branchId,
        string $actorId,
        ?string $lockedPeriodYm,
        string $posOrderId,
        float $subtotalAfterDiscount,
        float $taxAmount,
        string $taxScheme,
        ?string $ipAddress = null,
    ): void {
        if ($lockedPeriodYm === null || $taxAmount < 0.01 || $taxScheme === 'NONE') {
            return;
        }

        $amendedYm = now()->format('Y-m');
        $record = TaxAmendmentRecord::create([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $tenantId,
            'branch_id' => $branchId,
            'pos_order_id' => $posOrderId,
            'original_period_ym' => $lockedPeriodYm,
            'amended_period_ym' => $amendedYm,
            'tax_type' => $taxScheme === 'PB1' ? 'PB1' : 'PPN',
            'dpp_amount' => number_format(max(0.0, $subtotalAfterDiscount), 4, '.', ''),
            'tax_amount' => number_format($taxAmount, 4, '.', ''),
            'status' => 'TAX_RETROACTIVE_AMENDMENT_REQUIRED',
            'notes' => "Auto-flagged retroactive offline POS tax from locked period {$lockedPeriodYm}.",
        ]);

        $this->auditLogger->logTenantEvent(
            tenantId: $tenantId,
            branchId: $branchId,
            actorId: $actorId,
            eventType: SecurityAuditEventType::TAX_RETROACTIVE_AMENDMENT_REQUIRED->value,
            targetType: 'tax_amendment_record',
            targetId: $record->id,
            auditMetadata: [
                'pos_order_id' => $posOrderId,
                'original_period_ym' => $lockedPeriodYm,
                'amended_period_ym' => $amendedYm,
                'tax_amount' => $taxAmount,
            ],
            ipAddress: $ipAddress,
        );
    }

    public function flagConcurrentOpnameIfAny(
        string $tenantId,
        string $branchId,
        string $posOrderId,
        string $productId,
        float $qtyDelta,
        CarbonInterface $txTimestamp,
    ): int {
        $matches = DB::table('stock_opnames as so')
            ->join('stock_opname_lines as sol', 'sol.stock_opname_id', '=', 'so.id')
            ->where('so.tenant_id', $tenantId)
            ->where('so.branch_id', $branchId)
            ->whereIn('so.status', ['IN_PROGRESS', 'PENDING_APPROVAL'])
            ->where('sol.product_id', $productId)
            ->where('so.started_at', '<=', $txTimestamp)
            ->where('sol.counted_at', '>=', $txTimestamp)
            ->select(['so.id as stock_opname_id'])
            ->get();

        $inserted = 0;
        foreach ($matches as $m) {
            $exists = DB::table('opname_concurrent_offline_reviews')
                ->where('tenant_id', $tenantId)
                ->where('stock_opname_id', $m->stock_opname_id)
                ->where('pos_order_id', $posOrderId)
                ->where('product_id', $productId)
                ->exists();

            if (! $exists) {
                DB::table('opname_concurrent_offline_reviews')->insert([
                    'id' => Uuid::v7()->toRfc4122(),
                    'tenant_id' => $tenantId,
                    'branch_id' => $branchId,
                    'stock_opname_id' => $m->stock_opname_id,
                    'pos_order_id' => $posOrderId,
                    'product_id' => $productId,
                    'offline_qty_delta' => number_format(-$qtyDelta, 4, '.', ''),
                    'reason_code' => 'OPNAME_CONCURRENT_OFFLINE_TX',
                    'status' => 'PENDING_REVIEW',
                ]);
                $inserted++;
            }
        }

        return $inserted;
    }
}
