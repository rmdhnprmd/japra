<?php

declare(strict_types=1);

namespace App\Services\Assets;

use App\Models\AssetDepreciationRun;
use App\Models\AssetDisposal;
use App\Models\AssetMaintenanceTicket;
use App\Models\FixedAsset;
use App\Models\JournalEntry;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use Carbon\CarbonInterface;
use Illuminate\Support\Carbon;

/**
 * Posts balanced append-only General Ledger journals for Fixed Asset acquisition,
 * maintenance expense, monthly straight-line depreciation, and disposal gain/loss.
 */
final class AssetAccountingService
{
    public function __construct(
        private readonly LedgerPostingService $ledger,
    ) {}

    public function postAcquisition(
        FixedAsset $asset,
        string $actorId,
        string $fundingCoaCode,
        ?CarbonInterface $postingDate = null,
    ): ?JournalEntry {
        $cost = round((float) $asset->acquisition_cost, 4);
        if ($cost <= 0.0) {
            return null;
        }

        $date = $postingDate ?? ($asset->acquisition_date ? Carbon::parse($asset->acquisition_date->toDateString()) : Carbon::now());

        return $this->ledger->post(
            tenantId: $asset->tenant_id,
            branchId: $asset->branch_id,
            actorId: $actorId,
            sourceType: 'ASSET_ACQUISITION',
            sourceId: $asset->id,
            description: sprintf('Fixed Asset Acquisition %s (%s)', $asset->asset_code, $asset->name),
            lines: [
                [
                    'coa_code' => SystemCoaCatalog::FIXED_ASSET,
                    'debit' => $cost,
                    'memo' => sprintf('Capitalize fixed asset %s', $asset->asset_code),
                ],
                [
                    'coa_code' => $fundingCoaCode,
                    'credit' => $cost,
                    'memo' => sprintf('Asset funding source (%s)', $asset->asset_code),
                ],
            ],
            postingDate: $date,
        );
    }

    public function postMaintenanceExpense(
        AssetMaintenanceTicket $ticket,
        FixedAsset $asset,
        string $actorId,
        float $amount,
        string $settlementCoaCode,
        CarbonInterface $postingDate,
    ): ?JournalEntry {
        $rounded = round($amount, 4);
        if ($rounded <= 0.0) {
            return null;
        }

        return $this->ledger->post(
            tenantId: $ticket->tenant_id,
            branchId: $ticket->branch_id,
            actorId: $actorId,
            sourceType: 'ASSET_MAINTENANCE',
            sourceId: $ticket->id,
            description: sprintf('Asset Maintenance %s — %s (%s)', $ticket->ticket_number, $asset->asset_code, $ticket->title),
            lines: [
                [
                    'coa_code' => SystemCoaCatalog::MAINTENANCE_EXPENSE,
                    'debit' => $rounded,
                    'memo' => sprintf('Maintenance expense %s (%s)', $ticket->ticket_number, $asset->asset_code),
                ],
                [
                    'coa_code' => $settlementCoaCode,
                    'credit' => $rounded,
                    'memo' => sprintf('Maintenance settlement %s', $ticket->ticket_number),
                ],
            ],
            postingDate: $postingDate,
        );
    }

    public function postMonthlyDepreciation(
        AssetDepreciationRun $run,
        string $actorId,
        float $totalAmount,
        CarbonInterface $postingDate,
        ?string $idempotencyKey = null,
    ): ?JournalEntry {
        $amount = round($totalAmount, 4);
        if ($amount <= 0.0) {
            return null;
        }

        return $this->ledger->post(
            tenantId: $run->tenant_id,
            branchId: $run->branch_id,
            actorId: $actorId,
            sourceType: 'ASSET_DEPRECIATION',
            sourceId: $run->id,
            description: sprintf('Monthly Asset Depreciation %s (%s)', $run->period_year_month, $run->run_number),
            lines: [
                [
                    'coa_code' => SystemCoaCatalog::DEPRECIATION_EXPENSE,
                    'debit' => $amount,
                    'memo' => sprintf('Monthly asset depreciation expense %s', $run->period_year_month),
                ],
                [
                    'coa_code' => SystemCoaCatalog::ACCUMULATED_DEPRECIATION,
                    'credit' => $amount,
                    'memo' => sprintf('Accumulated depreciation %s', $run->period_year_month),
                ],
            ],
            postingDate: $postingDate,
            idempotencyKey: $idempotencyKey,
        );
    }

    public function postDisposal(
        AssetDisposal $disposal,
        FixedAsset $asset,
        string $actorId,
        CarbonInterface $postingDate,
    ): JournalEntry {
        $cost = round((float) $disposal->acquisition_cost_snapshot, 4);
        $accDep = round((float) $disposal->accumulated_depreciation_snapshot, 4);
        $proceeds = round((float) $disposal->disposal_proceeds, 4);
        $bookValue = round(max(0.0, $cost - $accDep), 4);
        $gainLoss = round($proceeds - $bookValue, 4);

        $lines = [];

        if ($proceeds > 0.0) {
            $proceedsCoa = $disposal->settlement_coa_code ?: SystemCoaCatalog::BANK;
            $lines[] = [
                'coa_code' => $proceedsCoa,
                'debit' => $proceeds,
                'memo' => sprintf('Proceeds from asset disposal %s (%s)', $disposal->disposal_number, $asset->asset_code),
            ];
        }

        if ($accDep > 0.0) {
            $lines[] = [
                'coa_code' => SystemCoaCatalog::ACCUMULATED_DEPRECIATION,
                'debit' => $accDep,
                'memo' => sprintf('Reverse accumulated depreciation %s', $asset->asset_code),
            ];
        }

        if ($gainLoss < -0.0001) {
            $lines[] = [
                'coa_code' => SystemCoaCatalog::ASSET_DISPOSAL_LOSS,
                'debit' => round(abs($gainLoss), 4),
                'memo' => sprintf('Loss on disposal (%s) %s', $disposal->disposal_reason, $asset->asset_code),
            ];
        }

        $lines[] = [
            'coa_code' => SystemCoaCatalog::FIXED_ASSET,
            'credit' => $cost,
            'memo' => sprintf('Derecognize fixed asset %s (%s)', $asset->asset_code, $asset->name),
        ];

        if ($gainLoss > 0.0001) {
            $lines[] = [
                'coa_code' => SystemCoaCatalog::ASSET_DISPOSAL_GAIN,
                'credit' => $gainLoss,
                'memo' => sprintf('Gain on disposal (%s) %s', $disposal->disposal_reason, $asset->asset_code),
            ];
        }

        return $this->ledger->post(
            tenantId: $disposal->tenant_id,
            branchId: $disposal->branch_id,
            actorId: $actorId,
            sourceType: 'ASSET_DISPOSAL',
            sourceId: $disposal->id,
            description: sprintf('Asset Disposal %s — %s (%s)', $disposal->disposal_number, $asset->asset_code, $disposal->disposal_reason),
            lines: $lines,
            postingDate: $postingDate,
        );
    }
}
