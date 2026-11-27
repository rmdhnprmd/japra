<?php

declare(strict_types=1);

namespace App\Actions\Inventory;

use App\Models\StockOpname;
use App\Models\User;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\Inventory\MovingAverageValuationService;
use App\Services\Notifications\NotificationDispatcher;

/**
 * Posts inventory adjustments (OPNAME_ADJ) and balanced GL journal when a Stock Opname is approved.
 * Must be called inside the Approval decision DB transaction.
 */
final class PostApprovedOpnameAction
{
    public function __construct(
        private readonly MovingAverageValuationService $valuation,
        private readonly LedgerPostingService $ledger,
        private readonly NotificationDispatcher $notifications,
    ) {}

    public function execute(StockOpname $opname, User $approver): void
    {
        $opname->loadMissing('lines');

        $netValueDelta = 0.0;

        foreach ($opname->lines as $line) {
            $variance = round((float) $line->adjustment_variance, 4);
            if (abs($variance) < 0.0001) {
                continue;
            }

            $res = $this->valuation->recordOpnameAdjustment(
                tenantId: $opname->tenant_id,
                branchId: $opname->branch_id,
                productId: $line->product_id,
                varianceQty: $variance,
                referenceId: $opname->id,
                occurredAt: $line->counted_at ?? now(),
            );

            $netValueDelta += $res['value_delta'];
        }

        $opname->forceFill([
            'status' => 'APPROVED',
            'approved_by' => $approver->id,
        ])->save();

        $this->notifications->notifyBranchMembers($opname->tenant_id, $opname->branch_id, [
            'category' => 'INVENTORY',
            'severity' => 'INFO',
            'title' => "Stock Opname Disetujui: {$opname->opname_number}",
            'body' => "Penyesuaian stok hasil opname {$opname->opname_number} telah dibukukan di cabang oleh {$approver->full_name}.",
            'action_url' => null,
            'target_type' => 'stock_opname',
            'target_id' => $opname->id,
            'metadata' => [
                'opname_number' => $opname->opname_number,
            ],
        ], excludeUserId: $approver->id);

        $absDelta = round(abs($netValueDelta), 4);
        if ($absDelta < 0.0001) {
            return;
        }

        $journalLines = $netValueDelta < 0.0
            ? [
                ['coa_code' => SystemCoaCatalog::INVENTORY_SHRINKAGE, 'debit' => $absDelta, 'memo' => "Stock opname shrinkage {$opname->opname_number}"],
                ['coa_code' => SystemCoaCatalog::INVENTORY, 'credit' => $absDelta, 'memo' => "Stock opname inventory reduction {$opname->opname_number}"],
            ]
            : [
                ['coa_code' => SystemCoaCatalog::INVENTORY, 'debit' => $absDelta, 'memo' => "Stock opname surplus {$opname->opname_number}"],
                ['coa_code' => SystemCoaCatalog::INVENTORY_SHRINKAGE, 'credit' => $absDelta, 'memo' => "Stock opname surplus offset {$opname->opname_number}"],
            ];

        $this->ledger->post(
            tenantId: $opname->tenant_id,
            branchId: $opname->branch_id,
            actorId: $approver->id,
            sourceType: 'STOCK_OPNAME',
            sourceId: $opname->id,
            description: "Stock Opname adjustment {$opname->opname_number}",
            lines: $journalLines,
        );
    }
}
