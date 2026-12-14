<?php

declare(strict_types=1);

namespace App\Actions\Purchasing;

use App\Data\StructuredBlockPayload;
use App\Enums\RuleCode;
use App\Exceptions\DomainBlockException;
use App\Models\ApPayment;
use App\Models\Branch;
use App\Models\CashBankAccount;
use App\Models\PurchaseOrder;
use App\Models\Supplier;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\Pdf\A4PdfHelper;
use App\Services\Rbac\BranchRoleDirectoryService;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\DocumentNumberGenerator;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Records a standalone AP Payment spanning 0 (Supplier Deposit / DP PO), 1, or many Supplier Bills
 * with deterministic row locking, 4-path AP SoD enforcement, and balanced GL posting.
 */
final class CreateApPaymentAction
{
    public function __construct(
        private readonly ApPaymentAllocationHelper $allocationHelper,
        private readonly ApPaymentLedgerPoster $ledgerPoster,
        private readonly SecurityAuditLogger $auditLogger,
        private readonly DocumentNumberGenerator $numberGenerator,
        private readonly ApprovalWorkflowService $approvalWorkflow,
        private readonly BranchRoleDirectoryService $roleDirectory,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, payment: ApPayment}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function execute(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        array $data,
        ?string $ipAddress = null,
    ): array {
        $paidAmount = round((float) ($data['paid_amount'] ?? 0), 4);
        if ($paidAmount <= 0.0) {
            return $this->error(Response::HTTP_UNPROCESSABLE_ENTITY, 'INVALID_AP_PAYMENT_AMOUNT', 'Payment amount must be greater than 0.');
        }

        $normalizedAllocations = $this->allocationHelper->normalizeAllocations($data['allocations'] ?? []);
        if (! $normalizedAllocations['ok']) {
            return $normalizedAllocations['failure'];
        }

        $allocations = $normalizedAllocations['items'];
        $allocatedTotal = $normalizedAllocations['allocated_total'];
        if ($allocatedTotal > ($paidAmount + 0.0001)) {
            return $this->error(
                Response::HTTP_UNPROCESSABLE_ENTITY,
                'ALLOCATION_EXCEEDS_PAYMENT',
                sprintf('Total bill allocations (Rp %s) exceed cash/bank paid amount (Rp %s).', number_format($allocatedTotal, 0, ',', '.'), number_format($paidAmount, 0, ',', '.')),
            );
        }

        $unallocatedAmount = max(0.0, round($paidAmount - $allocatedTotal, 4));
        $paymentTypeResult = $this->resolvePaymentType($data, $allocations, $unallocatedAmount);
        if (is_array($paymentTypeResult)) {
            return $paymentTypeResult;
        }
        $paymentType = $paymentTypeResult;

        $actor->loadMissing('roles');
        $isBm = ! $actor->isTenantAdmin() && $actor->hasRole('BRANCH_MANAGER') && ! $actor->hasRole('ACCOUNTANT');
        if ($allocations === [] && ($sodError = $this->evaluateDepositBmAuthority($tenant, $branch, $isBm, $paidAmount))) {
            return $sodError;
        }

        $reference = trim((string) $data['transfer_reference']);
        $notes = isset($data['notes']) && trim((string) $data['notes']) !== '' ? trim((string) $data['notes']) : null;
        $purchaseOrderId = isset($data['purchase_order_id']) && is_string($data['purchase_order_id']) && trim($data['purchase_order_id']) !== '' ? trim($data['purchase_order_id']) : null;
        $timezone = A4PdfHelper::resolveWorkspaceTimezone($branch->timezone, $tenant->default_timezone);
        $paymentDate = isset($data['payment_date']) && is_string($data['payment_date']) && trim($data['payment_date']) !== ''
            ? Carbon::parse($data['payment_date'], $timezone)->toDateString()
            : now($timezone)->toDateString();

        try {
            return DB::transaction(function () use (
                $tenant, $branch, $actor, $data, $allocations, $paidAmount, $allocatedTotal,
                $unallocatedAmount, $paymentType, $purchaseOrderId, $paymentDate, $reference, $notes, $isBm, $ipAddress,
            ): array {
                $supplier = Supplier::query()->where('tenant_id', $tenant->id)->lockForUpdate()->find($data['supplier_id']);
                if (! $supplier instanceof Supplier) {
                    throw new ApPaymentAbortException($this->error(Response::HTTP_NOT_FOUND, 'SUPPLIER_NOT_FOUND', 'Supplier not found.'));
                }

                $account = CashBankAccount::query()->where('tenant_id', $tenant->id)->where('branch_id', $branch->id)->where('is_active', true)->lockForUpdate()->find($data['cash_bank_account_id']);
                if (! $account instanceof CashBankAccount) {
                    throw new ApPaymentAbortException($this->error(Response::HTTP_UNPROCESSABLE_ENTITY, 'INVALID_CASH_BANK_ACCOUNT', 'Selected active Cash/Bank account was not found in this branch.'));
                }

                $currentBalance = round((float) $account->balance, 4);
                if ($currentBalance + 0.0001 < $paidAmount) {
                    throw new ApPaymentAbortException($this->error(Response::HTTP_UNPROCESSABLE_ENTITY, 'INSUFFICIENT_CASH_BANK_BALANCE', sprintf('Insufficient balance in %s (available: Rp %s, required: Rp %s).', $account->name, number_format($currentBalance, 0, ',', '.'), number_format($paidAmount, 0, ',', '.'))));
                }

                $linkedPo = $this->resolveLinkedPurchaseOrder($tenant, $branch, $actor, $supplier, $purchaseOrderId, $isBm);
                $lockedBills = $this->allocationHelper->lockAndValidateBills($tenant, $branch, $actor, $supplier, $allocations);

                $account->forceFill(['balance' => number_format(round($currentBalance - $paidAmount, 4), 4, '.', '')])->save();

                $paymentId = Uuid::v7()->toRfc4122();
                $paymentNumber = $this->numberGenerator->next($tenant->id, 'ap_payments', 'payment_number', 'APY');
                $journalEntry = $this->ledgerPoster->post($tenant, $branch->id, $actor, $supplier, $account, $linkedPo, $paymentId, $paymentNumber, $paymentType, $paymentDate, $reference, $paidAmount, $unallocatedAmount, $allocations, $lockedBills);

                $now = now();
                $payment = ApPayment::create([
                    'id' => $paymentId,
                    'tenant_id' => $tenant->id,
                    'branch_id' => $branch->id,
                    'supplier_id' => $supplier->id,
                    'purchase_order_id' => $linkedPo?->id,
                    'payment_number' => $paymentNumber,
                    'payment_type' => $paymentType,
                    'cash_bank_account_id' => $account->id,
                    'payment_date' => $paymentDate,
                    'transfer_reference' => $reference,
                    'payment_proof_attachment_key' => is_string($data['payment_proof_attachment_key'] ?? null) ? $data['payment_proof_attachment_key'] : null,
                    'paid_amount' => number_format($paidAmount, 4, '.', ''),
                    'allocated_amount' => number_format($allocatedTotal, 4, '.', ''),
                    'unallocated_amount' => number_format($unallocatedAmount, 4, '.', ''),
                    'status' => 'POSTED',
                    'journal_entry_id' => $journalEntry->id,
                    'paid_by' => $actor->id,
                    'paid_at' => $now,
                    'notes' => $notes,
                    'is_sample_data' => (bool) $supplier->is_sample_data,
                ]);

                $allocationSummary = $this->allocationHelper->applyAllocations($tenant, $branch, $actor, $payment, $account, $reference, $now, $allocations, $lockedBills);

                $this->auditLogger->logTenantEvent(
                    tenantId: $tenant->id,
                    branchId: $branch->id,
                    actorId: $actor->id,
                    eventType: 'AP_PAYMENT_POSTED',
                    targetType: 'ap_payment',
                    targetId: $payment->id,
                    auditMetadata: [
                        'payment_number' => $paymentNumber, 'payment_type' => $paymentType, 'supplier_id' => $supplier->id,
                        'purchase_order_id' => $linkedPo?->id, 'paid_amount' => $paidAmount, 'allocated_amount' => $allocatedTotal,
                        'unallocated_amount' => $unallocatedAmount, 'allocations' => $allocationSummary,
                        'journal_entry_id' => $journalEntry->id, 'transfer_reference' => $reference,
                    ],
                    ipAddress: $ipAddress,
                );

                return [
                    'ok' => true,
                    'payment' => $payment->fresh(['branch', 'supplier', 'cashBankAccount', 'payer', 'purchaseOrder:id,po_number,status,total_amount', 'journalEntry:id,journal_number,posting_date', 'allocations.supplierBill:id,bill_number,status,total_amount,paid_amount,debited_amount,due_date']),
                ];
            });
        } catch (DomainBlockException $e) {
            return ['ok' => false, 'status' => $e->httpStatus, 'block' => $e->payload];
        } catch (ApPaymentAbortException $e) {
            return $e->failure;
        }
    }

    /**
     * @param  array<string, mixed>  $data
     * @param  list<array{supplier_bill_id: string, amount: float}>  $allocations
     * @return string|array{ok: false, status: int, error: string, message: string}
     */
    private function resolvePaymentType(array $data, array $allocations, float $unallocatedAmount): string|array
    {
        $requestedType = strtoupper(trim((string) ($data['payment_type'] ?? '')));
        $allowOverpayment = (bool) ($data['allow_overpayment'] ?? false);

        if ($allocations === []) {
            return ($requestedType === 'SUPPLIER_DEPOSIT' || $allowOverpayment)
                ? 'SUPPLIER_DEPOSIT'
                : $this->error(Response::HTTP_UNPROCESSABLE_ENTITY, 'DEPOSIT_CONFIRMATION_REQUIRED', 'A payment with no bill allocations must be marked as Supplier Deposit (SUPPLIER_DEPOSIT) or explicitly confirmed as Supplier Credit (1125).');
        }

        if ($unallocatedAmount > 0.0001 && ! $allowOverpayment) {
            return $this->error(
                Response::HTTP_UNPROCESSABLE_ENTITY,
                'OVERPAYMENT_CONFIRMATION_REQUIRED',
                sprintf('Payment amount exceeds total bill allocations by Rp %s. Explicit overpayment confirmation is required to post surplus into Supplier Credit Receivable (1125).', number_format($unallocatedAmount, 0, ',', '.')),
            );
        }

        return count($allocations) >= 2 ? 'MULTI_BILL' : 'BILL_PAYMENT';
    }

    /**
     * @return array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}|null
     */
    private function evaluateDepositBmAuthority(Tenant $tenant, Branch $branch, bool $isBm, float $paidAmount): ?array
    {
        if (! $isBm) {
            return null;
        }
        if ($tenant->sod_profile === 'STRICT' && $this->roleDirectory->hasActiveAccountant($tenant->id, $branch->id)) {
            return $this->error(Response::HTTP_FORBIDDEN, 'ACCOUNTANT_PAYER_REQUIRED', 'Supplier deposits and AP disbursements must be executed by an independent Branch Accountant.');
        }

        $rule = $this->approvalWorkflow->resolveRule($tenant->id, 'SUPPLIER_BILL');
        $managerLimit = $rule !== null ? (float) $rule->manager_limit : ApprovalWorkflowService::DEFAULT_MANAGER_LIMIT;
        if ($paidAmount > $managerLimit) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => new StructuredBlockPayload(ruleCode: RuleCode::MANAGER_LIMIT_EXCEEDED, responseCategory: RuleCode::MANAGER_LIMIT_EXCEEDED->category(), i18nKey: 'sod.error.manager_limit', userMessage: 'Supplier deposit exceeds Branch Manager limit and must be disbursed by Tenant Admin.', nextStepActor: 'TENANT_ADMIN'),
            ];
        }

        return null;
    }

    private function resolveLinkedPurchaseOrder(Tenant $tenant, Branch $branch, User $actor, Supplier $supplier, ?string $purchaseOrderId, bool $isBm): ?PurchaseOrder
    {
        if ($purchaseOrderId === null) {
            return null;
        }
        $linkedPo = PurchaseOrder::query()->where('tenant_id', $tenant->id)->find($purchaseOrderId);
        if (! $linkedPo instanceof PurchaseOrder || $linkedPo->branch_id !== $branch->id || $linkedPo->supplier_id !== $supplier->id || in_array($linkedPo->status, ['CANCELLED', 'CLOSED'], true)) {
            throw new ApPaymentAbortException($this->error(Response::HTTP_UNPROCESSABLE_ENTITY, 'INVALID_PURCHASE_ORDER', 'Linked Purchase Order must exist, belong to the selected supplier and branch, and be open.'));
        }
        if ($isBm && $tenant->sod_profile === 'STRICT' && $linkedPo->approved_by === $actor->id) {
            throw new DomainBlockException(
                new StructuredBlockPayload(ruleCode: RuleCode::SOD_NO_INDEPENDENT_CHECKER, responseCategory: RuleCode::SOD_NO_INDEPENDENT_CHECKER->category(), i18nKey: 'sod.error.no_checker', userMessage: 'In Strict SoD profile, a Branch Manager who approved the Purchase Order cannot also disburse a supplier deposit against it.', nextStepActor: 'TENANT_ADMIN', auditMetadata: ['purchase_order_id' => $linkedPo->id]),
                Response::HTTP_FORBIDDEN,
            );
        }

        return $linkedPo;
    }

    /** @return array{ok: false, status: int, error: string, message: string} */
    private function error(int $status, string $error, string $message): array
    {
        return ['ok' => false, 'status' => $status, 'error' => $error, 'message' => $message];
    }
}
