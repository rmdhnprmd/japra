<?php

declare(strict_types=1);

namespace App\Services\Approvals;

use App\Models\ApprovalItem;
use App\Models\User;

/**
 * Dispatches atomic Approval Inbox callbacks for Finance, AP/AR, GL, Bank Rec, Accounting Periods, and Shortage Claims.
 */
final class FinanceApprovalOutcomeHandler
{
    public function __construct(
        private readonly ApApprovalOutcomeHandler $apHandler,
        private readonly GlTreasuryApprovalOutcomeHandler $glTreasuryHandler,
    ) {}

    /**
     * @param  array<string, mixed>  $input
     */
    public function handle(
        string $subjectType,
        ApprovalItem $item,
        string $outcome,
        User $actor,
        array $input = [],
        ?string $ipAddress = null,
    ): bool {
        return match ($subjectType) {
            'SUPPLIER_BILL' => $this->apHandler->handleSupplierBill($item, $outcome, $actor, $input, $ipAddress),
            'SUPPLIER_BILL_VERIFY' => $this->apHandler->handleSupplierBillVerify($item, $outcome, $actor, $input, $ipAddress),
            'AP_SETTLEMENT' => $this->apHandler->handleApSettlement($item, $outcome, $actor, $input, $ipAddress),
            'AR_VERIFICATION' => $this->glTreasuryHandler->handleArVerification($item, $outcome, $actor, $input, $ipAddress),
            'CUSTOMER_REFUND' => $this->glTreasuryHandler->handleCustomerRefund($item, $outcome, $actor, $ipAddress),
            'MANUAL_JOURNAL' => $this->glTreasuryHandler->handleManualJournal($item, $outcome, $actor),
            'OPENING_BALANCE' => $this->glTreasuryHandler->handleOpeningBalance($item, $outcome, $actor),
            'BANK_RECONCILIATION_ADJ' => $this->glTreasuryHandler->handleBankReconciliationAdj($item, $outcome, $actor),
            'PERIOD_LOCK' => $this->glTreasuryHandler->handlePeriodLock($item, $outcome, $actor, $ipAddress),
            'PERIOD_REOPEN' => $this->glTreasuryHandler->handlePeriodReopen($item, $outcome, $actor),
            'SHORTAGE_CLAIM_WRITE_OFF' => $this->glTreasuryHandler->handleShortageClaimWriteOff($item, $outcome, $actor),
            default => false,
        };
    }
}
