<?php

declare(strict_types=1);

namespace App\Services\Approvals;

use App\Actions\Approvals\SubmitApprovalAction;
use App\Actions\Assets\ManageAssetDisposalAction;
use App\Actions\Assets\ManageAssetMaintenanceAction;
use App\Actions\Assets\RunAssetDepreciationAction;
use App\Actions\Inventory\PostApprovedOpnameAction;
use App\Actions\Inventory\PostApprovedStockAdjustmentAction;
use App\Actions\Pos\ManagePosShiftAction;
use App\Actions\Pos\PosAnomalyAndQuarantineAction;
use App\Actions\Pos\PosSyncResolutionAction;
use App\Actions\Pos\PosVoidAndRefundAction;
use App\Actions\Sales\ManageSalesOrderAction;
use App\Exceptions\DomainBlockException;
use App\Models\ApprovalItem;
use App\Models\BranchTransfer;
use App\Models\CreditNote;
use App\Models\Customer;
use App\Models\DebitNote;
use App\Models\Project;
use App\Models\ProjectMilestone;
use App\Models\ProjectTimesheet;
use App\Models\ProjectTimesheetEntry;
use App\Models\PurchaseOrder;
use App\Models\PurchaseRequisition;
use App\Models\SalesOrder;
use App\Models\StockAdjustment;
use App\Models\StockOpname;
use App\Models\Supplier;
use App\Models\User;
use App\Services\Accounting\AccountingPeriodGuard;
use App\Services\Rbac\DigitalSignaturePolicy;
use Illuminate\Contracts\Container\Container;
use Illuminate\Support\Carbon;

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

        if (($item->action_payload['submission_origin'] ?? null) === SubmitApprovalAction::ORIGIN_MANUAL_PUBLIC_API) {
            return;
        }

        $type = strtoupper((string) $item->subject_type);

        if ($this->financeHandler->handle($type, $item, $outcome, $actor, $input, $ipAddress)) {
            return;
        }

        match ($type) {
            'PO', 'PURCHASE_ORDER' => $this->handlePurchaseOrder($item, $outcome, $actor),
            'STOCK_OPNAME' => $this->handleStockOpname($item, $outcome, $actor),
            'STOCK_ADJUSTMENT' => $this->handleStockAdjustment($item, $outcome, $actor),
            'BRANCH_TRANSFER' => $this->handleBranchTransfer($item, $outcome),
            'SUPPLIER_BANK_CHANGE' => $this->handleSupplierBankChange($item, $outcome),
            'SO', 'SALES_ORDER' => $this->handleSalesOrder($item, $outcome, $actor),
            'CUSTOMER_CREDIT_LIMIT' => $this->handleCustomerCreditLimit($item, $outcome),
            'CREDIT_NOTE' => $this->handleCreditNote($item, $outcome, $actor),
            'DEBIT_NOTE' => $this->handleDebitNote($item, $outcome, $actor),
            'PURCHASE_REQUISITION' => $this->handlePurchaseRequisition($item, $outcome, $actor),
            'PAYROLL_FINAL' => $this->container->make(PayrollApprovalOutcomeHandler::class)->handle($item, $outcome, $actor, $input, $ipAddress),
            'POS_REFUND' => $this->container->make(PosVoidAndRefundAction::class)->applyApprovedRefund($item, $outcome, $actor),
            'POS_COVER_SHIFT_VARIANCE' => $outcome === 'APPROVED' ? $this->container->make(ManagePosShiftAction::class)->applyApprovedCoverShiftVariance($item, $actor) : null,
            'POS_SYNC_FAILED_COVER_SHIFT' => $this->container->make(PosSyncResolutionAction::class)->applyApprovedCoverShiftSyncResolution($item, $outcome, $actor),
            'POS_QUARANTINE_RECONCILE' => $this->container->make(PosAnomalyAndQuarantineAction::class)->applyApprovedQuarantineReconcile($item, $outcome, $actor),
            'PROJECT_MILESTONE_BILLING' => $this->handleProjectMilestoneBilling($item, $outcome, $actor),
            'PROJECT_TIMESHEET' => $this->handleProjectTimesheet($item, $outcome, $actor),
            'ASSET_MAINTENANCE' => $this->container->make(ManageAssetMaintenanceAction::class)->applyApprovedTicket($item, $outcome, $actor),
            'ASSET_DEPRECIATION' => $this->container->make(RunAssetDepreciationAction::class)->applyApprovedDepreciation($item, $outcome, $actor),
            'ASSET_DISPOSAL' => $this->container->make(ManageAssetDisposalAction::class)->applyApprovedDisposal($item, $outcome, $actor),
            default => null,
        };
    }

    private function handlePurchaseOrder(ApprovalItem $item, string $outcome, User $actor): void
    {
        $po = PurchaseOrder::query()
            ->where('tenant_id', $item->tenant_id)
            ->find($item->subject_id);

        if (! $po instanceof PurchaseOrder || $po->status !== 'PENDING_APPROVAL') {
            return;
        }

        if ($outcome === 'APPROVED') {
            $po->forceFill([
                'status' => 'APPROVED',
                ...DigitalSignaturePolicy::approvedSignatureAttributes($actor),
            ])->save();
        } elseif ($outcome === 'REJECTED') {
            $po->forceFill(['status' => 'CANCELLED'])->save();
        } elseif ($outcome === 'REQUEST_CHANGES') {
            $po->forceFill([
                'status' => 'DRAFT',
                ...DigitalSignaturePolicy::clearedApproverAttributes(),
            ])->save();
        }
    }

    private function handleStockOpname(ApprovalItem $item, string $outcome, User $actor): void
    {
        $opname = StockOpname::query()
            ->where('tenant_id', $item->tenant_id)
            ->find($item->subject_id);

        if (! $opname instanceof StockOpname || $opname->status !== 'PENDING_APPROVAL') {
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

    private function handleStockAdjustment(ApprovalItem $item, string $outcome, User $actor): void
    {
        $adjustment = StockAdjustment::query()
            ->where('tenant_id', $item->tenant_id)
            ->lockForUpdate()
            ->find($item->subject_id);

        if (! $adjustment instanceof StockAdjustment || $adjustment->status !== 'PENDING_APPROVAL') {
            return;
        }

        if ($outcome === 'APPROVED') {
            $this->container->make(PostApprovedStockAdjustmentAction::class)->execute($adjustment, $actor);
        } elseif ($outcome === 'REJECTED') {
            $adjustment->forceFill([
                'status' => 'CANCELLED',
                'cancelled_at' => now(),
            ])->save();
        } elseif ($outcome === 'REQUEST_CHANGES') {
            $adjustment->forceFill(['status' => 'DRAFT'])->save();
        }
    }

    private function handleBranchTransfer(ApprovalItem $item, string $outcome): void
    {
        $transfer = BranchTransfer::query()
            ->where('tenant_id', $item->tenant_id)
            ->find($item->subject_id);

        if (! $transfer instanceof BranchTransfer || $transfer->status !== 'PENDING_APPROVAL') {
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

        if (! $supplier instanceof Supplier || $supplier->bank_change_status !== 'PENDING_APPROVAL') {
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

        if (! $so instanceof SalesOrder || $so->status !== 'PENDING_APPROVAL') {
            return;
        }

        if ($outcome === 'APPROVED') {
            $now = now();
            $so->forceFill([
                'status' => 'CONFIRMED',
                'confirmed_at' => $now,
                ...DigitalSignaturePolicy::approvedSignatureAttributes($actor, $now),
            ])->save();
        } elseif ($outcome === 'REJECTED') {
            $this->container->make(ManageSalesOrderAction::class)->releaseCommittedStock($so);
            $so->forceFill(['status' => 'CANCELLED'])->save();
        } elseif ($outcome === 'REQUEST_CHANGES') {
            $this->container->make(ManageSalesOrderAction::class)->releaseCommittedStock($so);
            $so->forceFill([
                'status' => 'DRAFT',
                ...DigitalSignaturePolicy::clearedApproverAttributes(),
            ])->save();
        }
    }

    private function handleCustomerCreditLimit(ApprovalItem $item, string $outcome): void
    {
        $customer = Customer::withTrashed()
            ->where('tenant_id', $item->tenant_id)
            ->lockForUpdate()
            ->find($item->subject_id);

        if (! $customer instanceof Customer || $customer->credit_limit_change_status !== 'PENDING_APPROVAL') {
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

        if (! $cn instanceof CreditNote || $cn->status !== 'PENDING_APPROVAL') {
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

    private function handleDebitNote(ApprovalItem $item, string $outcome, User $actor): void
    {
        $dn = DebitNote::query()
            ->where('tenant_id', $item->tenant_id)
            ->lockForUpdate()
            ->find($item->subject_id);

        if (! $dn instanceof DebitNote || $dn->status !== 'PENDING_APPROVAL') {
            return;
        }

        if ($outcome === 'APPROVED') {
            $dn->forceFill(['status' => 'APPROVED', 'approved_by' => $actor->id, 'approved_at' => now()])->save();
        } elseif ($outcome === 'REJECTED') {
            $dn->forceFill(['status' => 'CANCELLED', 'cancelled_by' => $actor->id, 'cancelled_at' => now()])->save();
        } elseif ($outcome === 'REQUEST_CHANGES') {
            $dn->forceFill(['status' => 'DRAFT', 'approved_by' => null, 'approved_at' => null])->save();
        }
    }

    private function handlePurchaseRequisition(ApprovalItem $item, string $outcome, User $actor): void
    {
        $pr = PurchaseRequisition::query()
            ->where('tenant_id', $item->tenant_id)
            ->lockForUpdate()
            ->find($item->subject_id);

        if (! $pr instanceof PurchaseRequisition || $pr->status !== 'PENDING_APPROVAL') {
            return;
        }

        if ($outcome === 'APPROVED') {
            $pr->forceFill([
                'status' => 'APPROVED',
                ...DigitalSignaturePolicy::approvedSignatureAttributes($actor),
            ])->save();
        } elseif ($outcome === 'REJECTED') {
            $pr->forceFill(['status' => 'CANCELLED'])->save();
        } elseif ($outcome === 'REQUEST_CHANGES') {
            $pr->forceFill([
                'status' => 'DRAFT',
                ...DigitalSignaturePolicy::clearedApproverAttributes(),
            ])->save();
        }
    }

    private function handleProjectMilestoneBilling(ApprovalItem $item, string $outcome, User $actor): void
    {
        $milestone = ProjectMilestone::query()
            ->where('tenant_id', $item->tenant_id)
            ->lockForUpdate()
            ->find($item->subject_id);

        if (! $milestone instanceof ProjectMilestone || $milestone->status !== 'BILLING_REQUESTED') {
            return;
        }

        if ($outcome === 'APPROVED') {
            $periodGuard = $this->container->make(AccountingPeriodGuard::class);
            $billingDate = $milestone->billing_date ?? Carbon::now();
            $check = $periodGuard->assertPostingAllowed($item->tenant_id, $milestone->branch_id, $billingDate);
            if (! $check['ok']) {
                throw new DomainBlockException($check['block'], $check['status']);
            }

            $milestone->forceFill([
                'status' => 'APPROVED',
                'approved_by' => $actor->id,
                'approved_at' => now(),
            ])->save();

            $project = Project::query()->where('tenant_id', $item->tenant_id)->lockForUpdate()->find($milestone->project_id);
            if ($project instanceof Project && ! in_array($project->status, ['INVOICED', 'CLOSED'], true)) {
                $project->forceFill(['status' => 'MILESTONE_BILLED'])->save();
            }
        } elseif (in_array($outcome, ['REJECTED', 'REQUEST_CHANGES'], true)) {
            $milestone->forceFill([
                'status' => $milestone->deliverable_file_path !== null ? 'DELIVERABLE_UPLOADED' : 'IN_PROGRESS',
            ])->save();
        }
    }

    private function handleProjectTimesheet(ApprovalItem $item, string $outcome, User $actor): void
    {
        $timesheet = ProjectTimesheet::query()
            ->with('entries')
            ->where('tenant_id', $item->tenant_id)
            ->lockForUpdate()
            ->find($item->subject_id);

        if (! $timesheet instanceof ProjectTimesheet || $timesheet->status !== 'SUBMITTED') {
            return;
        }

        if ($outcome === 'APPROVED') {
            $periodGuard = $this->container->make(AccountingPeriodGuard::class);
            foreach ($timesheet->entries as $entry) {
                if ($entry->work_date === null) {
                    continue;
                }
                $check = $periodGuard->assertPostingAllowed($item->tenant_id, $timesheet->branch_id, $entry->work_date);
                if (! $check['ok']) {
                    throw new DomainBlockException($check['block'], $check['status']);
                }
            }

            $timesheet->forceFill([
                'status' => 'APPROVED',
                'approved_by' => $actor->id,
                'approved_at' => now(),
                'decision_notes' => $item->decision_notes,
            ])->save();

            ProjectTimesheetEntry::query()
                ->where('tenant_id', $item->tenant_id)
                ->where('timesheet_id', $timesheet->id)
                ->update(['status' => 'APPROVED', 'updated_at' => now()]);
        } elseif ($outcome === 'REQUEST_CHANGES') {
            $timesheet->forceFill([
                'status' => 'DRAFT',
                'decision_notes' => $item->decision_notes,
            ])->save();

            ProjectTimesheetEntry::query()
                ->where('tenant_id', $item->tenant_id)
                ->where('timesheet_id', $timesheet->id)
                ->update(['status' => 'DRAFT', 'updated_at' => now()]);
        } elseif ($outcome === 'REJECTED') {
            $timesheet->forceFill([
                'status' => 'REJECTED',
                'decision_notes' => $item->decision_notes,
            ])->save();

            ProjectTimesheetEntry::query()
                ->where('tenant_id', $item->tenant_id)
                ->where('timesheet_id', $timesheet->id)
                ->update(['status' => 'REJECTED', 'updated_at' => now()]);
        }
    }
}
