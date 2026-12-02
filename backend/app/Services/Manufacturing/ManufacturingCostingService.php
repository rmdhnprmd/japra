<?php

declare(strict_types=1);

namespace App\Services\Manufacturing;

use App\Models\JournalEntry;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use Carbon\CarbonInterface;

/**
 * Posts balanced WIP material-issue and Finished Goods receipt costing journals.
 */
final class ManufacturingCostingService
{
    public function __construct(
        private readonly LedgerPostingService $ledger,
    ) {}

    public function postMaterialIssue(
        string $tenantId,
        string $branchId,
        string $actorId,
        string $workOrderId,
        string $woNumber,
        float $totalMaterialCost,
        ?CarbonInterface $postingDate = null,
    ): ?JournalEntry {
        $amount = round($totalMaterialCost, 4);
        if ($amount <= 0.0) {
            return null;
        }

        return $this->ledger->post(
            tenantId: $tenantId,
            branchId: $branchId,
            actorId: $actorId,
            sourceType: 'MFG_WO_ISSUE',
            sourceId: $workOrderId,
            description: sprintf('Material issue to WIP for Work Order %s', $woNumber),
            lines: [
                [
                    'coa_code' => SystemCoaCatalog::WORK_IN_PROCESS,
                    'debit' => $amount,
                    'memo' => sprintf('WIP material consumption (%s)', $woNumber),
                ],
                [
                    'coa_code' => SystemCoaCatalog::INVENTORY,
                    'credit' => $amount,
                    'memo' => sprintf('Raw material issued (%s)', $woNumber),
                ],
            ],
            postingDate: $postingDate,
        );
    }

    public function postFinishedGoodsReceipt(
        string $tenantId,
        string $branchId,
        string $actorId,
        string $workOrderId,
        string $woNumber,
        float $wipReleased,
        float $overheadCost,
        float $laborCost,
        float $fgTotalCost,
        float $scrapCost,
        ?CarbonInterface $postingDate = null,
    ): ?JournalEntry {
        $wip = round($wipReleased, 4);
        $appliedConversion = round($overheadCost + $laborCost, 4);
        $fg = round($fgTotalCost, 4);
        $scrap = round($scrapCost, 4);

        if (($fg + $scrap) <= 0.0 || ($wip + $appliedConversion) <= 0.0) {
            return null;
        }

        $lines = [];
        if ($fg > 0.0) {
            $lines[] = [
                'coa_code' => SystemCoaCatalog::INVENTORY,
                'debit' => $fg,
                'memo' => sprintf('Finished goods receipt (%s)', $woNumber),
            ];
        }
        if ($scrap > 0.0) {
            $lines[] = [
                'coa_code' => SystemCoaCatalog::MANUFACTURING_SCRAP_EXPENSE,
                'debit' => $scrap,
                'memo' => sprintf('Manufacturing scrap expense (%s)', $woNumber),
            ];
        }
        if ($wip > 0.0) {
            $lines[] = [
                'coa_code' => SystemCoaCatalog::WORK_IN_PROCESS,
                'credit' => $wip,
                'memo' => sprintf('WIP released to finished goods (%s)', $woNumber),
            ];
        }
        if ($appliedConversion > 0.0) {
            $lines[] = [
                'coa_code' => SystemCoaCatalog::MANUFACTURING_OVERHEAD_APPLIED,
                'credit' => $appliedConversion,
                'memo' => sprintf('Overhead & labor applied (%s)', $woNumber),
            ];
        }

        return $this->ledger->post(
            tenantId: $tenantId,
            branchId: $branchId,
            actorId: $actorId,
            sourceType: 'MFG_WO_OUTPUT',
            sourceId: $workOrderId,
            description: sprintf('Finished goods costing receipt for Work Order %s', $woNumber),
            lines: $lines,
            postingDate: $postingDate,
        );
    }
}
