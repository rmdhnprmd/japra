<?php

declare(strict_types=1);

namespace App\Actions\Sales;

use App\Data\StructuredBlockPayload;
use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\CashBankAccount;
use App\Models\Customer;
use App\Models\CustomerRefund;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\Sales\CustomerCreditPoolService;
use App\Services\SecurityAuditLogger;
use App\Services\Sod\SodRuleEngine;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Handles Approval Inbox outcome execution (GL disbursement & FIFO credit consumption)
 * and pending refund cancellation for Customer Refunds.
 */
final class CustomerRefundDisbursementHandler
{
    public function __construct(
        private readonly CustomerCreditPoolService $creditPool,
        private readonly LedgerPostingService $ledger,
        private readonly SecurityAuditLogger $auditLogger,
        private readonly SodRuleEngine $sodEngine,
    ) {}

    public function applyApprovalOutcome(ApprovalItem $item, string $outcome, User $actor, ?string $ipAddress = null): void
    {
        $refund = CustomerRefund::query()
            ->where('tenant_id', $item->tenant_id)
            ->lockForUpdate()
            ->find($item->subject_id);

        if (! $refund instanceof CustomerRefund || $refund->status !== 'PENDING_APPROVAL') {
            return;
        }

        Customer::withTrashed()->where('tenant_id', $item->tenant_id)->lockForUpdate()->find($refund->customer_id);

        if ($outcome === 'REJECTED') {
            $refund->forceFill(['status' => 'REJECTED', 'rejection_reason' => $item->decision_notes])->save();
            $this->auditLogger->logTenantEvent(
                tenantId: $item->tenant_id,
                branchId: $refund->branch_id,
                actorId: $actor->id,
                eventType: 'CUSTOMER_REFUND_REJECTED',
                targetType: 'customer_refund',
                targetId: $refund->id,
                auditMetadata: ['refund_number' => $refund->refund_number, 'customer_id' => $refund->customer_id, 'amount' => (float) $refund->amount, 'reason' => $item->decision_notes],
                ipAddress: $ipAddress,
            );

            return;
        }

        if ($outcome !== 'APPROVED') {
            return;
        }

        $account = CashBankAccount::query()
            ->where('tenant_id', $item->tenant_id)
            ->where('branch_id', $refund->branch_id)
            ->lockForUpdate()
            ->find($refund->cash_bank_account_id);

        if (! $account instanceof CashBankAccount || ! $account->is_active) {
            throw new \InvalidArgumentException('Selected Cash/Bank account is inactive or missing in this branch.');
        }

        $refundAmount = round((float) $refund->amount, 4);
        $currentBalance = round((float) $account->balance, 4);
        if (($currentBalance + 0.0001) < $refundAmount) {
            throw new \InvalidArgumentException(sprintf('Insufficient balance in %s (available: Rp %s, required: Rp %s).', $account->name, number_format($currentBalance, 0, ',', '.'), number_format($refundAmount, 0, ',', '.')));
        }

        $consumed = $this->creditPool->consumeBranchCreditFifo($item->tenant_id, $refund->branch_id, $refund->customer_id, $refundAmount, 'REFUND', $refund->id);
        if (! $consumed['ok']) {
            throw new \InvalidArgumentException($consumed['message']);
        }

        $account->forceFill(['balance' => number_format(max(0.0, round($currentBalance - $refundAmount, 4)), 4, '.', '')])->save();

        $refLabel = $refund->transfer_reference ?: $refund->refund_number;
        $journalEntry = $this->ledger->post(
            tenantId: $item->tenant_id,
            branchId: $refund->branch_id,
            actorId: $actor->id,
            sourceType: 'CUSTOMER_REFUND',
            sourceId: $refund->customer_id,
            description: "Customer Refund {$refund->refund_number} ({$refLabel})",
            lines: [
                ['coa_code' => SystemCoaCatalog::CUSTOMER_OVERPAYMENT_LIABILITY, 'debit' => $refundAmount, 'memo' => "Clear customer credit liability ({$refund->refund_number})"],
                ['coa_id' => $account->coa_id, 'credit' => $refundAmount, 'memo' => "Refund disbursed from {$account->name}"],
            ],
            postingDate: $refund->refund_date ?? now(),
        );

        $now = now();
        $refund->forceFill([
            'status' => 'POSTED',
            'source_breakdown' => $consumed['slices'],
            'journal_entry_id' => $journalEntry->id,
            'approved_by' => $actor->id,
            'approved_at' => $now,
            'posted_at' => $now,
        ])->save();

        $this->auditLogger->logTenantEvent(
            tenantId: $item->tenant_id,
            branchId: $refund->branch_id,
            actorId: $actor->id,
            eventType: 'CUSTOMER_REFUND_POSTED',
            targetType: 'customer_refund',
            targetId: $refund->id,
            auditMetadata: [
                'refund_number' => $refund->refund_number,
                'customer_id' => $refund->customer_id,
                'amount' => $refundAmount,
                'cash_bank_account_name' => $account->name,
                'transfer_reference' => $refund->transfer_reference,
                'slices' => $consumed['slices'],
                'journal_entry_id' => $journalEntry->id,
            ],
            ipAddress: $ipAddress,
        );
    }

    /**
     * @return array{ok: true, refund: CustomerRefund}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function cancelPendingRefund(Tenant $tenant, Branch $branch, User $actor, CustomerRefund $refund, ?string $ipAddress = null): array
    {
        if ($refund->branch_id !== $branch->id) {
            return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $this->sodEngine->branchContextMismatch($branch->id, $refund->branch_id)];
        }
        if ($refund->status !== 'PENDING_APPROVAL') {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'REFUND_NOT_CANCELLABLE', 'message' => "Refund {$refund->refund_number} in status {$refund->status} cannot be cancelled."];
        }

        return DB::transaction(function () use ($tenant, $branch, $actor, $refund, $ipAddress): array {
            $lockedRefund = CustomerRefund::query()->where('tenant_id', $tenant->id)->where('branch_id', $branch->id)->lockForUpdate()->find($refund->id);
            if (! $lockedRefund instanceof CustomerRefund || $lockedRefund->status !== 'PENDING_APPROVAL') {
                return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'REFUND_NOT_CANCELLABLE', 'message' => 'Only pending refund requests can be cancelled.'];
            }

            $lockedRefund->forceFill(['status' => 'CANCELLED'])->save();

            if ($lockedRefund->approval_item_id !== null) {
                ApprovalItem::query()
                    ->where('tenant_id', $tenant->id)
                    ->whereKey($lockedRefund->approval_item_id)
                    ->whereIn('status', ['PENDING', 'ESCALATED', 'REQUEST_CHANGES'])
                    ->update(['status' => 'CANCELLED', 'decided_by' => $actor->id, 'decided_at' => now(), 'decision_notes' => 'Cancelled by requester']);
            }

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branch->id,
                actorId: $actor->id,
                eventType: 'CUSTOMER_REFUND_CANCELLED',
                targetType: 'customer_refund',
                targetId: $lockedRefund->id,
                auditMetadata: ['refund_number' => $lockedRefund->refund_number, 'customer_id' => $lockedRefund->customer_id, 'amount' => (float) $lockedRefund->amount],
                ipAddress: $ipAddress,
            );

            return ['ok' => true, 'refund' => $lockedRefund->fresh(['branch', 'customer', 'cashBankAccount', 'requester'])];
        });
    }
}
