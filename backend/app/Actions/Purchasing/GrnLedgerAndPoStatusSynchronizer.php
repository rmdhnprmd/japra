<?php

declare(strict_types=1);

namespace App\Actions\Purchasing;

use App\Models\GoodsReceivedNote;
use App\Models\JournalEntry;
use App\Models\PurchaseOrder;
use App\Models\PurchaseOrderLine;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;

/**
 * Synchronizes parent Purchase Order receiving status and posts GRN receipt/reversal journals.
 */
final class GrnLedgerAndPoStatusSynchronizer
{
    public function __construct(
        private readonly LedgerPostingService $ledger,
    ) {}

    public function syncPurchaseOrderStatus(PurchaseOrder $po): string
    {
        $po->load('lines');
        $allReceived = $po->lines->every(
            static fn (PurchaseOrderLine $l): bool => ((float) $l->received_qty + 0.0001) >= (float) $l->ordered_qty,
        );
        $anyReceived = $po->lines->some(
            static fn (PurchaseOrderLine $l): bool => (float) $l->received_qty > 0.0001,
        );

        $nextPoStatus = $allReceived
            ? 'FULLY_RECEIVED'
            : ($anyReceived ? 'PARTIALLY_RECEIVED' : 'APPROVED');

        $po->forceFill(['status' => $nextPoStatus])->save();

        return $nextPoStatus;
    }

    /**
     * @param  array<string, float>  $capexDebitsByCoa
     */
    public function postReceiptJournal(
        string $tenantId,
        string $branchId,
        string $actorId,
        GoodsReceivedNote $grn,
        float $inventoryValue,
        float $cogsVariance,
        float $clearingCredit,
        float $purchasePriceVariance = 0.0,
        array $capexDebitsByCoa = [],
    ): void {
        $capexTotal = round(array_sum($capexDebitsByCoa), 4);
        if ($clearingCredit < 0.0001 && abs($inventoryValue) < 0.0001 && abs($purchasePriceVariance) < 0.0001 && $capexTotal < 0.0001) {
            return;
        }

        $lines = [];
        if ($inventoryValue >= 0.0001) {
            $lines[] = ['coa_code' => SystemCoaCatalog::INVENTORY, 'debit' => $inventoryValue, 'memo' => "Inventory receipt {$grn->grn_number}"];
        }
        foreach ($capexDebitsByCoa as $coaCode => $capexAmt) {
            $roundedCapex = round((float) $capexAmt, 4);
            if ($roundedCapex >= 0.0001) {
                $lines[] = ['coa_code' => (string) $coaCode, 'debit' => $roundedCapex, 'memo' => "CapEx Asset receipt {$grn->grn_number}"];
            }
        }
        if ($cogsVariance > 0.0001) {
            $lines[] = ['coa_code' => SystemCoaCatalog::COGS_VARIANCE, 'debit' => $cogsVariance, 'memo' => "Negative-stock COGS variance {$grn->grn_number}"];
        } elseif ($cogsVariance < -0.0001) {
            $lines[] = ['coa_code' => SystemCoaCatalog::COGS_VARIANCE, 'credit' => abs($cogsVariance), 'memo' => "Negative-stock COGS variance {$grn->grn_number}"];
        }
        if ($purchasePriceVariance > 0.0001) {
            $lines[] = ['coa_code' => SystemCoaCatalog::PURCHASE_PRICE_VARIANCE, 'debit' => $purchasePriceVariance, 'memo' => "Standard cost purchase price variance {$grn->grn_number}"];
        } elseif ($purchasePriceVariance < -0.0001) {
            $lines[] = ['coa_code' => SystemCoaCatalog::PURCHASE_PRICE_VARIANCE, 'credit' => abs($purchasePriceVariance), 'memo' => "Standard cost purchase price variance {$grn->grn_number}"];
        }
        if ($clearingCredit >= 0.0001) {
            $lines[] = ['coa_code' => SystemCoaCatalog::GRN_CLEARING, 'credit' => $clearingCredit, 'memo' => "Unbilled AP clearing {$grn->grn_number}"];
        }

        if (count($lines) >= 2) {
            $this->ledger->post(
                tenantId: $tenantId,
                branchId: $branchId,
                actorId: $actorId,
                sourceType: 'GRN',
                sourceId: $grn->id,
                description: "Goods Received Note {$grn->grn_number}",
                lines: $lines,
            );
        }
    }

    public function postReversalJournal(
        string $tenantId,
        string $branchId,
        string $actorId,
        GoodsReceivedNote $grn,
        string $reason,
        float $inventoryValueRemovedTotal,
    ): ?JournalEntry {
        $original = JournalEntry::query()
            ->with('lines.account')
            ->where('tenant_id', $tenantId)
            ->where('source_type', 'GRN')
            ->where('source_id', $grn->id)
            ->first();

        if (! $original instanceof JournalEntry || $original->lines->isEmpty()) {
            return null;
        }

        $alreadyReversed = JournalEntry::query()
            ->where('tenant_id', $tenantId)
            ->where('reversal_of_journal_id', $original->id)
            ->exists();

        if ($alreadyReversed) {
            return null;
        }

        $reversedLines = [];
        $totalDebit = 0.0;
        $totalCredit = 0.0;

        foreach ($original->lines as $line) {
            $code = $line->account?->code;
            if ($code === SystemCoaCatalog::INVENTORY || $code === SystemCoaCatalog::COGS_VARIANCE) {
                continue;
            }
            $debit = round((float) $line->credit, 4);
            $credit = round((float) $line->debit, 4);
            $reversedLines[] = [
                'coa_id' => $line->coa_id,
                'debit' => $debit,
                'credit' => $credit,
                'memo' => "Reversal of {$grn->grn_number}: ".($line->memo ?? ''),
            ];
            $totalDebit += $debit;
            $totalCredit += $credit;
        }

        if ($inventoryValueRemovedTotal >= 0.0001) {
            $reversedLines[] = [
                'coa_code' => SystemCoaCatalog::INVENTORY,
                'credit' => $inventoryValueRemovedTotal,
                'memo' => "Reversal of {$grn->grn_number}: Inventory receipt",
            ];
            $totalCredit += $inventoryValueRemovedTotal;
        }

        $varianceDiff = round($totalDebit - $totalCredit, 4);
        if ($varianceDiff > 0.0001) {
            $reversedLines[] = [
                'coa_code' => SystemCoaCatalog::COGS_VARIANCE,
                'credit' => $varianceDiff,
                'memo' => "Reversal of {$grn->grn_number}: Valuation variance adjustment",
            ];
        } elseif ($varianceDiff < -0.0001) {
            $reversedLines[] = [
                'coa_code' => SystemCoaCatalog::COGS_VARIANCE,
                'debit' => abs($varianceDiff),
                'memo' => "Reversal of {$grn->grn_number}: Valuation variance adjustment",
            ];
        }

        return $this->ledger->post(
            tenantId: $tenantId,
            branchId: $branchId,
            actorId: $actorId,
            sourceType: 'REVERSAL',
            sourceId: $grn->id,
            description: sprintf('GRN Reversal %s (%s)', $grn->grn_number, $reason),
            lines: $reversedLines,
            reversalOfJournalId: $original->id,
        );
    }
}
