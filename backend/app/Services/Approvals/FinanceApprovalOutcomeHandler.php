<?php

declare(strict_types=1);

namespace App\Services\Approvals;

use App\Actions\Finance\ManageAccountingPeriodAction;
use App\Actions\Finance\ManageCashBankAndReconciliationAction;
use App\Actions\Finance\ManageCoaAndOpeningBalanceAction;
use App\Actions\Finance\ManageJournalEntryAction;
use App\Actions\Finance\PayApAction;
use App\Actions\Finance\ResolveShortageClaimAction;
use App\Actions\Finance\VerifyThreeWayMatchAction;
use App\Actions\Sales\VerifyArAction;
use App\Exceptions\DomainBlockException;
use App\Models\AccountingPeriod;
use App\Models\ApprovalItem;
use App\Models\BankReconciliation;
use App\Models\Branch;
use App\Models\CashBankAccount;
use App\Models\SalesInvoice;
use App\Models\SupplierBill;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\ApSodRoutingService;
use Illuminate\Contracts\Container\Container;

/**
 * Handles atomic Approval Inbox callbacks for Finance, AP/AR, GL, Bank Rec, Accounting Periods, and Shortage Claims.
 * Uses lazy Container resolution for Actions that depend back on ApprovalWorkflowService to avoid circular DI loops.
 */
final class FinanceApprovalOutcomeHandler
{
    public function __construct(
        private readonly Container $container,
        private readonly ApSodRoutingService $apRouting,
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
            'SUPPLIER_BILL' => $this->handleSupplierBill($item, $outcome, $actor, $input, $ipAddress),
            'SUPPLIER_BILL_VERIFY' => $this->handleSupplierBillVerify($item, $outcome, $actor, $input, $ipAddress),
            'AP_SETTLEMENT' => $this->handleApSettlement($item, $outcome, $actor, $input, $ipAddress),
            'AR_VERIFICATION' => $this->handleArVerification($item, $outcome, $actor, $input, $ipAddress),
            'MANUAL_JOURNAL' => $this->handleManualJournal($item, $outcome, $actor),
            'OPENING_BALANCE' => $this->handleOpeningBalance($item, $outcome, $actor),
            'BANK_RECONCILIATION_ADJ' => $this->handleBankReconciliationAdj($item, $outcome, $actor),
            'PERIOD_LOCK' => $this->handlePeriodLock($item, $outcome, $actor, $ipAddress),
            'PERIOD_REOPEN' => $this->handlePeriodReopen($item, $outcome, $actor),
            'SHORTAGE_CLAIM_WRITE_OFF' => $this->handleShortageClaimWriteOff($item, $outcome, $actor),
            default => false,
        };
    }

    /**
     * @param  array<string, mixed>  $input
     */
    private function handleSupplierBill(ApprovalItem $item, string $outcome, User $actor, array $input, ?string $ipAddress): bool
    {
        $bill = SupplierBill::query()
            ->where('tenant_id', $item->tenant_id)
            ->lockForUpdate()
            ->find($item->subject_id);

        if (! $bill instanceof SupplierBill) {
            return true;
        }

        if ($outcome === 'APPROVED') {
            $bill->forceFill([
                'status' => 'APPROVED',
                'approved_by' => $actor->id,
                'approved_at' => now(),
            ])->save();

            $settlement = isset($input['settlement']) && is_array($input['settlement']) ? $input['settlement'] : null;
            if ($settlement !== null) {
                $this->settleSupplierBill($item, $bill, $actor, $settlement, $ipAddress);
            }
        } elseif ($outcome === 'REJECTED') {
            $bill->forceFill(['status' => 'CANCELLED'])->save();
        } elseif ($outcome === 'REQUEST_CHANGES') {
            $bill->forceFill(['status' => 'DRAFT'])->save();
        }

        return true;
    }

    /**
     * @param  array<string, mixed>  $input
     */
    private function handleSupplierBillVerify(ApprovalItem $item, string $outcome, User $actor, array $input, ?string $ipAddress): bool
    {
        $bill = SupplierBill::query()
            ->where('tenant_id', $item->tenant_id)
            ->lockForUpdate()
            ->find($item->subject_id);

        if (! $bill instanceof SupplierBill) {
            return true;
        }

        if ($bill->status !== 'PENDING_VERIFICATION') {
            throw new \InvalidArgumentException("Supplier Bill {$bill->bill_number} is no longer PENDING_VERIFICATION (current: {$bill->status}).");
        }

        if ($outcome === 'APPROVED') {
            $match = $this->apRouting->evaluateThreeWayMatch($bill);
            if (! $match['matched']) {
                throw new \InvalidArgumentException($match['mismatch_reason'] ?? '3-Way Match mismatch prevented bill approval.');
            }

            $this->container->make(VerifyThreeWayMatchAction::class)->postAccrualJournal($item->tenant_id, $bill->branch_id, $actor->id, $bill, $match);
            $bill->forceFill([
                'status' => 'APPROVED',
                'verified_by' => $actor->id,
                'verified_at' => now(),
                'approved_by' => $actor->id,
                'approved_at' => now(),
            ])->save();

            $settlement = isset($input['settlement']) && is_array($input['settlement']) ? $input['settlement'] : null;
            if ($settlement !== null) {
                $this->settleSupplierBill($item, $bill, $actor, $settlement, $ipAddress);
            }
        } elseif ($outcome === 'REJECTED') {
            $bill->forceFill(['status' => 'CANCELLED'])->save();
        } elseif ($outcome === 'REQUEST_CHANGES') {
            $bill->forceFill(['status' => 'DRAFT'])->save();
        }

        return true;
    }

    /**
     * @param  array<string, mixed>  $input
     */
    private function handleApSettlement(ApprovalItem $item, string $outcome, User $actor, array $input, ?string $ipAddress): bool
    {
        $bill = SupplierBill::query()
            ->where('tenant_id', $item->tenant_id)
            ->lockForUpdate()
            ->find($item->subject_id);

        if (! $bill instanceof SupplierBill) {
            return true;
        }

        if ($outcome === 'APPROVED') {
            $settlement = isset($input['settlement']) && is_array($input['settlement']) ? $input['settlement'] : null;
            if ($settlement === null) {
                throw new \InvalidArgumentException('Cash/Bank settlement details (account, payment date, reference) are required for AP Emergency Settlement.');
            }
            $this->settleSupplierBill($item, $bill, $actor, $settlement, $ipAddress);
        } elseif (in_array($outcome, ['REJECTED', 'REQUEST_CHANGES'], true)) {
            $bill->forceFill(['settlement_approval_item_id' => null])->save();
        }

        return true;
    }

    /**
     * @param  array<string, mixed>  $settlement
     */
    private function settleSupplierBill(ApprovalItem $item, SupplierBill $bill, User $actor, array $settlement, ?string $ipAddress): void
    {
        $tenant = Tenant::query()->findOrFail($item->tenant_id);
        $account = $this->resolveBranchCashBankAccount($item->tenant_id, $bill->branch_id, $settlement);
        $openAmount = max(0.0, round((float) $bill->total_amount - (float) $bill->paid_amount, 4));
        $requested = isset($item->action_payload['amount']) ? (float) $item->action_payload['amount'] : $openAmount;
        $payAmount = min($openAmount, max(0.0, round($requested, 4)));

        if ($payAmount <= 0.0) {
            throw new \InvalidArgumentException('Supplier bill has no remaining open AP balance.');
        }

        $this->container->make(PayApAction::class)->applyPayment(
            tenant: $tenant,
            actor: $actor,
            bill: $bill,
            account: $account,
            payAmount: $payAmount,
            paymentDate: (string) ($settlement['payment_date'] ?? now()->toDateString()),
            reference: (string) ($settlement['transfer_reference'] ?? 'TA-APPROVAL-SETTLEMENT'),
            notes: $settlement['proof_note'] ?? $item->decision_notes,
            isEmergencyTaSettlement: $actor->isTenantAdmin(),
            ipAddress: $ipAddress,
        );
    }

    /**
     * @param  array<string, mixed>  $input
     */
    private function handleArVerification(ApprovalItem $item, string $outcome, User $actor, array $input, ?string $ipAddress): bool
    {
        if ($outcome !== 'APPROVED') {
            return true;
        }

        $invoice = SalesInvoice::query()
            ->where('tenant_id', $item->tenant_id)
            ->lockForUpdate()
            ->find($item->subject_id);

        if (! $invoice instanceof SalesInvoice) {
            return true;
        }

        $payload = is_array($item->action_payload) ? $item->action_payload : [];
        $settlement = isset($input['settlement']) && is_array($input['settlement']) ? $input['settlement'] : [];
        $merged = array_merge($payload, $settlement);

        $tenant = Tenant::query()->findOrFail($item->tenant_id);
        $account = $this->resolveBranchCashBankAccount($item->tenant_id, $invoice->branch_id, $merged);
        $openBalance = max(0.0, round((float) $invoice->total_amount - (float) $invoice->paid_amount - (float) $invoice->credited_amount, 4));
        $payAmount = min($openBalance, max(0.0, round((float) ($merged['amount'] ?? $openBalance), 4)));

        if ($payAmount <= 0.0) {
            throw new \InvalidArgumentException('Sales invoice has no remaining open AR balance.');
        }

        $this->container->make(VerifyArAction::class)->applyVerifiedSettlement(
            tenant: $tenant,
            actor: $actor,
            invoice: $invoice,
            account: $account,
            payAmount: $payAmount,
            paymentDate: (string) ($merged['payment_date'] ?? now()->toDateString()),
            reference: (string) ($merged['transfer_reference'] ?? 'AR-TA-VERIFIED'),
            notes: $merged['proof_note'] ?? $merged['notes'] ?? $item->decision_notes,
            ownerApproved: $actor->isTenantAdmin(),
            ipAddress: $ipAddress,
        );

        return true;
    }

    private function handleManualJournal(ApprovalItem $item, string $outcome, User $actor): bool
    {
        if ($outcome === 'APPROVED') {
            $this->container->make(ManageJournalEntryAction::class)->postApprovedManualJournal($item, $actor);
        }

        return true;
    }

    private function handleOpeningBalance(ApprovalItem $item, string $outcome, User $actor): bool
    {
        if ($outcome === 'APPROVED') {
            $this->container->make(ManageCoaAndOpeningBalanceAction::class)->postApprovedOpeningBalance($item, $actor);
        }

        return true;
    }

    private function handleBankReconciliationAdj(ApprovalItem $item, string $outcome, User $actor): bool
    {
        if ($outcome === 'APPROVED') {
            $this->container->make(ManageCashBankAndReconciliationAction::class)->applyApprovedAdjustment($item, $actor);
        } elseif (in_array($outcome, ['REJECTED', 'REQUEST_CHANGES'], true)) {
            $rec = BankReconciliation::query()
                ->where('tenant_id', $item->tenant_id)
                ->lockForUpdate()
                ->find($item->subject_id);

            if ($rec instanceof BankReconciliation && $rec->status === 'PENDING_APPROVAL') {
                $rec->forceFill(['status' => 'IN_PROGRESS'])->save();
            }
        }

        return true;
    }

    private function handlePeriodLock(ApprovalItem $item, string $outcome, User $actor, ?string $ipAddress): bool
    {
        if ($outcome !== 'APPROVED') {
            return true;
        }

        $period = AccountingPeriod::query()
            ->where('tenant_id', $item->tenant_id)
            ->lockForUpdate()
            ->find($item->subject_id);

        if (! $period instanceof AccountingPeriod) {
            return true;
        }

        $tenant = Tenant::query()->findOrFail($item->tenant_id);
        $branch = Branch::query()->where('tenant_id', $item->tenant_id)->findOrFail($period->branch_id);

        $res = $this->container->make(ManageAccountingPeriodAction::class)->executeLock($tenant, $branch, $actor, $period, $ipAddress);
        if (! $res['ok']) {
            if (isset($res['block'])) {
                throw new DomainBlockException($res['block'], $res['status']);
            }
            throw new \InvalidArgumentException($res['message'] ?? 'Period failed pre-lock validation.');
        }

        return true;
    }

    private function handlePeriodReopen(ApprovalItem $item, string $outcome, User $actor): bool
    {
        if ($outcome !== 'APPROVED') {
            return true;
        }

        $period = AccountingPeriod::query()
            ->where('tenant_id', $item->tenant_id)
            ->lockForUpdate()
            ->find($item->subject_id);

        if ($period instanceof AccountingPeriod) {
            $this->container->make(ManageAccountingPeriodAction::class)->openReopenWindow($period, $actor);
        }

        return true;
    }

    private function handleShortageClaimWriteOff(ApprovalItem $item, string $outcome, User $actor): bool
    {
        if ($outcome === 'APPROVED') {
            $this->container->make(ResolveShortageClaimAction::class)->applyApprovedWriteOff($item, $actor);
        }

        return true;
    }

    /**
     * @param  array<string, mixed>  $settlement
     */
    private function resolveBranchCashBankAccount(string $tenantId, string $branchId, array $settlement): CashBankAccount
    {
        if (! empty($settlement['cash_bank_account_id'])) {
            $byId = CashBankAccount::query()
                ->where('tenant_id', $tenantId)
                ->where('branch_id', $branchId)
                ->lockForUpdate()
                ->find((string) $settlement['cash_bank_account_id']);

            if ($byId instanceof CashBankAccount) {
                return $byId;
            }
        }

        $name = trim((string) ($settlement['cash_bank_account_name'] ?? ''));
        if ($name !== '') {
            $byName = CashBankAccount::query()
                ->where('tenant_id', $tenantId)
                ->where('branch_id', $branchId)
                ->whereRaw('LOWER(name) = ?', [strtolower($name)])
                ->lockForUpdate()
                ->first();

            if ($byName instanceof CashBankAccount) {
                return $byName;
            }
        }

        throw new \InvalidArgumentException("Cash/Bank account [{$name}] was not found in branch context for settlement.");
    }
}
