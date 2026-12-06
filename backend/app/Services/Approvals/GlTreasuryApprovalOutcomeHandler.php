<?php

declare(strict_types=1);

namespace App\Services\Approvals;

use App\Actions\Finance\ManageAccountingPeriodAction;
use App\Actions\Finance\ManageCashBankAndReconciliationAction;
use App\Actions\Finance\ManageCoaAndOpeningBalanceAction;
use App\Actions\Finance\ManageJournalEntryAction;
use App\Actions\Finance\ResolveShortageClaimAction;
use App\Actions\Sales\VerifyArAction;
use App\Exceptions\DomainBlockException;
use App\Models\AccountingPeriod;
use App\Models\ApprovalItem;
use App\Models\BankReconciliation;
use App\Models\Branch;
use App\Models\SalesInvoice;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Contracts\Container\Container;

final class GlTreasuryApprovalOutcomeHandler
{
    public function __construct(
        private readonly Container $container,
        private readonly SettlementAccountResolver $accountResolver,
    ) {}

    /**
     * @param  array<string, mixed>  $input
     */
    public function handleArVerification(ApprovalItem $item, string $outcome, User $actor, array $input, ?string $ipAddress): bool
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
        $account = $this->accountResolver->resolveActiveForBranch($item->tenant_id, $invoice->branch_id, $merged);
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

    public function handleManualJournal(ApprovalItem $item, string $outcome, User $actor): bool
    {
        if ($outcome === 'APPROVED') {
            $this->container->make(ManageJournalEntryAction::class)->postApprovedManualJournal($item, $actor);
        }

        return true;
    }

    public function handleOpeningBalance(ApprovalItem $item, string $outcome, User $actor): bool
    {
        if ($outcome === 'APPROVED') {
            $this->container->make(ManageCoaAndOpeningBalanceAction::class)->postApprovedOpeningBalance($item, $actor);
        }

        return true;
    }

    public function handleBankReconciliationAdj(ApprovalItem $item, string $outcome, User $actor): bool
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

    public function handlePeriodLock(ApprovalItem $item, string $outcome, User $actor, ?string $ipAddress): bool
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

    public function handlePeriodReopen(ApprovalItem $item, string $outcome, User $actor): bool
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

    public function handleShortageClaimWriteOff(ApprovalItem $item, string $outcome, User $actor): bool
    {
        if ($outcome === 'APPROVED') {
            $this->container->make(ResolveShortageClaimAction::class)->applyApprovedWriteOff($item, $actor);
        }

        return true;
    }
}
