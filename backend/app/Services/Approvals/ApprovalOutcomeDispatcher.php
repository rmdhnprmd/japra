<?php

declare(strict_types=1);

namespace App\Services\Approvals;

use App\Actions\Inventory\PostApprovedOpnameAction;
use App\Actions\Pos\ManagePosShiftAction;
use App\Actions\Pos\PosAnomalyAndQuarantineAction;
use App\Actions\Pos\PosSyncResolutionAction;
use App\Actions\Pos\PosVoidAndRefundAction;
use App\Actions\Sales\ManageSalesOrderAction;
use App\Models\ApprovalItem;
use App\Models\BranchTransfer;
use App\Models\CreditNote;
use App\Models\Customer;
use App\Models\PurchaseOrder;
use App\Models\SalesOrder;
use App\Models\StockOpname;
use App\Models\Supplier;
use App\Models\User;
use Illuminate\Contracts\Container\Container;

/**
 * Atomically applies operational document transitions & GL postings when an ApprovalItem is decided.
 * Uses lazy container resolution for downstream workflow Actions to avoid circular DI graphs.
 */
final class ApprovalOutcomeDispatcher
{
    public function __construct(
        private readonly Container $container,
        private readonly FinanceApprovalOutcomeHandler $financeHandler,
    ) {}

    /**
     * @param  array<string, mixed>  $input
     */
    public function handle(
        ApprovalItem $item,
        string $outcome,
        User $actor,
        array $input = [],
        ?string $ipAddress = null,
    ): void {
        if ($item->subject_id === null) {
            return;
        }

        $type = strtoupper((string) $item->subject_type);

        if ($this->financeHandler->handle($type, $item, $outcome, $actor, $input, $ipAddress)) {
            return;
        }

        match ($type) {
            'PO', 'PURCHASE_ORDER' => $this->handlePurchaseOrder($item, $outcome, $actor),
            'STOCK_OPNAME' => $this->handleStockOpname($item, $outcome, $actor),
            'BRANCH_TRANSFER' => $this->handleBranchTransfer($item, $outcome),
            'SUPPLIER_BANK_CHANGE' => $this->handleSupplierBankChange($item, $outcome),
            'SO', 'SALES_ORDER' => $this->handleSalesOrder($item, $outcome, $actor),
            'CUSTOMER_CREDIT_LIMIT' => $this->handleCustomerCreditLimit($item, $outcome),
            'CREDIT_NOTE' => $this->handleCreditNote($item, $outcome, $actor),
            'PAYROLL_FINAL' => $this->container->make(PayrollApprovalOutcomeHandler::class)->handle($item, $outcome, $actor, $input, $ipAddress),
            'POS_REFUND' => $this->container->make(PosVoidAndRefundAction::class)->applyApprovedRefund($item, $outcome, $actor),
            'POS_COVER_SHIFT_VARIANCE' => $outcome === 'APPROVED' ? $this->container->make(ManagePosShiftAction::class)->applyApprovedCoverShiftVariance($item, $actor) : null,
            'POS_SYNC_FAILED_COVER_SHIFT' => $this->container->make(PosSyncResolutionAction::class)->applyApprovedCoverShiftSyncResolution($item, $outcome, $actor),
            'POS_QUARANTINE_RECONCILE' => $this->container->make(PosAnomalyAndQuarantineAction::class)->applyApprovedQuarantineReconcile($item, $outcome, $actor),
            default => null,
        };
    }

    private function handlePurchaseOrder(ApprovalItem $item, string $outcome, User $actor): void
    {
        $po = PurchaseOrder::query()
            ->where('tenant_id', $item->tenant_id)
            ->find($item->subject_id);

        if (! $po instanceof PurchaseOrder) {
            return;
        }

        if ($outcome === 'APPROVED') {
            $po->forceFill([
                'status' => 'APPROVED',
                'approved_by' => $actor->id,
                'approver_signature' => $actor->signature_data_url,
                'approved_at' => now(),
            ])->save();
        } elseif ($outcome === 'REJECTED') {
            $po->forceFill(['status' => 'CANCELLED'])->save();
        } elseif ($outcome === 'REQUEST_CHANGES') {
            $po->forceFill([
                'status' => 'DRAFT',
                'approved_by' => null,
                'approver_signature' => null,
                'approved_at' => null,
            ])->save();
        }
    }

    private function handleStockOpname(ApprovalItem $item, string $outcome, User $actor): void
    {
        $opname = StockOpname::query()
            ->where('tenant_id', $item->tenant_id)
            ->find($item->subject_id);

        if (! $opname instanceof StockOpname) {
            return;
        }

        if ($outcome === 'APPROVED') {
            $this->container->make(PostApprovedOpnameAction::class)->execute($opname, $actor);
        } elseif ($outcome === 'REJECTED') {
            $opname->forceFill(['status' => 'REJECTED'])->save();
        } elseif ($outcome === 'REQUEST_CHANGES') {
            $opname->forceFill(['status' => 'IN_PROGRESS'])->save();
        }
    }

    private function handleBranchTransfer(ApprovalItem $item, string $outcome): void
    {
        $transfer = BranchTransfer::query()
            ->where('tenant_id', $item->tenant_id)
            ->find($item->subject_id);

        if (! $transfer instanceof BranchTransfer) {
            return;
        }

        if ($outcome === 'APPROVED') {
            $transfer->forceFill(['status' => 'DRAFT'])->save();
        } elseif ($outcome === 'REJECTED') {
            $transfer->forceFill(['status' => 'CANCELLED'])->save();
        }
    }

    private function handleSupplierBankChange(ApprovalItem $item, string $outcome): void
    {
        $supplier = Supplier::withTrashed()
            ->where('tenant_id', $item->tenant_id)
            ->find($item->subject_id);

        if (! $supplier instanceof Supplier) {
            return;
        }

        if ($outcome === 'APPROVED' && is_array($supplier->pending_bank_payload)) {
            $pending = $supplier->pending_bank_payload;
            $supplier->forceFill([
                'bank_code' => $pending['bank_code'] ?? $supplier->bank_code,
                'bank_account_number' => $pending['bank_account_number'] ?? $supplier->bank_account_number,
                'bank_account_holder' => $pending['bank_account_holder'] ?? $supplier->bank_account_holder,
                'pending_bank_payload' => null,
                'bank_change_status' => 'NONE',
            ])->save();
        } elseif ($outcome === 'REJECTED') {
            $supplier->forceFill([
                'pending_bank_payload' => null,
                'bank_change_status' => 'NONE',
            ])->save();
        }
    }

    private function handleSalesOrder(ApprovalItem $item, string $outcome, User $actor): void
    {
        $so = SalesOrder::query()
            ->where('tenant_id', $item->tenant_id)
            ->lockForUpdate()
            ->find($item->subject_id);

        if (! $so instanceof SalesOrder) {
            return;
        }

        if ($outcome === 'APPROVED') {
            $so->forceFill([
                'status' => 'CONFIRMED',
                'approved_by' => $actor->id,
                'confirmed_at' => now(),
            ])->save();
        } elseif ($outcome === 'REJECTED') {
            $this->container->make(ManageSalesOrderAction::class)->releaseCommittedStock($so);
            $so->forceFill(['status' => 'CANCELLED'])->save();
        } elseif ($outcome === 'REQUEST_CHANGES') {
            $this->container->make(ManageSalesOrderAction::class)->releaseCommittedStock($so);
            $so->forceFill(['status' => 'DRAFT'])->save();
        }
    }

    private function handleCustomerCreditLimit(ApprovalItem $item, string $outcome): void
    {
        $customer = Customer::query()
            ->where('tenant_id', $item->tenant_id)
            ->lockForUpdate()
            ->find($item->subject_id);

        if (! $customer instanceof Customer) {
            return;
        }

        if ($outcome === 'APPROVED') {
            $proposed = $item->action_payload['proposed_credit_limit'] ?? $customer->pending_credit_limit;
            $customer->forceFill([
                'credit_limit' => $proposed !== null ? number_format((float) $proposed, 4, '.', '') : $customer->credit_limit,
                'pending_credit_limit' => null,
                'credit_limit_change_status' => 'NONE',
            ])->save();
        } elseif (in_array($outcome, ['REJECTED', 'REQUEST_CHANGES'], true)) {
            $customer->forceFill([
                'pending_credit_limit' => null,
                'credit_limit_change_status' => 'NONE',
            ])->save();
        }
    }

    private function handleCreditNote(ApprovalItem $item, string $outcome, User $actor): void
    {
        $cn = CreditNote::query()
            ->where('tenant_id', $item->tenant_id)
            ->lockForUpdate()
            ->find($item->subject_id);

        if (! $cn instanceof CreditNote) {
            return;
        }

        if ($outcome === 'APPROVED') {
            $cn->forceFill(['status' => 'APPROVED', 'approved_by' => $actor->id])->save();
        } elseif ($outcome === 'REJECTED') {
            $cn->forceFill(['status' => 'REJECTED'])->save();
        } elseif ($outcome === 'REQUEST_CHANGES') {
            $cn->forceFill(['status' => 'DRAFT'])->save();
        }
    }
}
