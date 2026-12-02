<?php

declare(strict_types=1);

namespace App\Services\Crm;

use App\Models\JournalEntry;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;

/**
 * Posts PSAK 72 deferred revenue liability journals for CRM loyalty point accrual and redemption.
 */
final class LoyaltyAccountingService
{
    public function __construct(
        private readonly LedgerPostingService $ledger,
    ) {}

    public function postPointAccrual(
        string $tenantId,
        string $branchId,
        string $actorId,
        string $ledgerId,
        int $points,
        float $monetaryValue,
        string $customerLabel,
    ): ?JournalEntry {
        $amount = round($monetaryValue, 4);
        if ($amount <= 0.0) {
            return null;
        }

        return $this->ledger->post(
            tenantId: $tenantId,
            branchId: $branchId,
            actorId: $actorId,
            sourceType: 'CRM_LOYALTY_EARN',
            sourceId: $ledgerId,
            description: sprintf('CRM loyalty points accrued (%d pts) for %s', $points, $customerLabel),
            lines: [
                [
                    'coa_code' => SystemCoaCatalog::POS_PROMOTIONAL_DISCOUNT,
                    'debit' => $amount,
                    'memo' => 'Deferred promotional discount for loyalty points earned',
                ],
                [
                    'coa_code' => SystemCoaCatalog::LOYALTY_POINTS_LIABILITY,
                    'credit' => $amount,
                    'memo' => 'PSAK 72 customer loyalty points liability',
                ],
            ],
        );
    }

    public function postPointRedemption(
        string $tenantId,
        string $branchId,
        string $actorId,
        string $ledgerId,
        int $points,
        float $monetaryValue,
        string $customerLabel,
    ): ?JournalEntry {
        $amount = round($monetaryValue, 4);
        if ($amount <= 0.0) {
            return null;
        }

        return $this->ledger->post(
            tenantId: $tenantId,
            branchId: $branchId,
            actorId: $actorId,
            sourceType: 'CRM_LOYALTY_REDEEM',
            sourceId: $ledgerId,
            description: sprintf('CRM loyalty points redeemed (%d pts) for %s', $points, $customerLabel),
            lines: [
                [
                    'coa_code' => SystemCoaCatalog::LOYALTY_POINTS_LIABILITY,
                    'debit' => $amount,
                    'memo' => 'Release PSAK 72 loyalty points liability on redemption',
                ],
                [
                    'coa_code' => SystemCoaCatalog::SALES_REVENUE,
                    'credit' => $amount,
                    'memo' => 'Recognize revenue on loyalty point redemption',
                ],
            ],
        );
    }
}
