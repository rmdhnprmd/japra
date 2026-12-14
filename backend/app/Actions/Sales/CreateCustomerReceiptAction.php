<?php

declare(strict_types=1);

namespace App\Actions\Sales;

use App\Data\StructuredBlockPayload;
use App\Enums\RuleCode;
use App\Exceptions\DomainBlockException;
use App\Models\ArReceipt;
use App\Models\Branch;
use App\Models\CashBankAccount;
use App\Models\Customer;
use App\Models\SalesOrder;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\Rbac\BranchRoleDirectoryService;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\DocumentNumberGenerator;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Records a standalone Customer Receipt spanning 0 (Customer Deposit / DP), 1, or many Sales Invoices
 * with deterministic row locking, strict SoD enforcement, and balanced GL posting.
 */
final class CreateCustomerReceiptAction
{
    public function __construct(
        private readonly ArVerificationSupport $arSupport,
        private readonly CustomerReceiptAllocationHelper $allocationHelper,
        private readonly CustomerReceiptLedgerPoster $ledgerPoster,
        private readonly SecurityAuditLogger $auditLogger,
        private readonly DocumentNumberGenerator $numberGenerator,
        private readonly ApprovalWorkflowService $approvalWorkflow,
        private readonly BranchRoleDirectoryService $roleDirectory,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, receipt: ArReceipt, owner_approved: bool}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function execute(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        array $data,
        ?string $ipAddress = null,
    ): array {
        $receivedAmount = round((float) ($data['received_amount'] ?? 0), 4);
        if ($receivedAmount <= 0.0) {
            return $this->error(Response::HTTP_UNPROCESSABLE_ENTITY, 'INVALID_RECEIPT_AMOUNT', 'Receipt amount must be greater than 0.');
        }

        $normalizedAllocations = $this->allocationHelper->normalizeAllocations($data['allocations'] ?? []);
        if (! $normalizedAllocations['ok']) {
            return $normalizedAllocations['failure'];
        }

        $allocations = $normalizedAllocations['items'];
        $allocatedTotal = $normalizedAllocations['allocated_total'];
        if ($allocatedTotal > ($receivedAmount + 0.0001)) {
            return $this->error(
                Response::HTTP_UNPROCESSABLE_ENTITY,
                'ALLOCATION_EXCEEDS_RECEIPT',
                sprintf('Total invoice allocations (Rp %s) exceed cash/bank received amount (Rp %s).', number_format($allocatedTotal, 0, ',', '.'), number_format($receivedAmount, 0, ',', '.')),
            );
        }

        $unallocatedAmount = max(0.0, round($receivedAmount - $allocatedTotal, 4));
        $receiptTypeResult = $this->resolveReceiptType($data, $allocations, $unallocatedAmount);
        if (is_array($receiptTypeResult)) {
            return $receiptTypeResult;
        }
        $receiptType = $receiptTypeResult;

        $actor->loadMissing('roles');
        $isBm = ! $actor->isTenantAdmin() && $actor->hasRole('BRANCH_MANAGER') && ! $actor->hasRole('ACCOUNTANT');
        $bmCheck = $this->evaluateBranchManagerAuthority($tenant, $branch, $isBm, $receivedAmount);
        if (! $bmCheck['ok']) {
            return $bmCheck['failure'];
        }
        $ownerApproved = $bmCheck['owner_approved'];

        $reference = trim((string) $data['transfer_reference']);
        $notes = isset($data['notes']) && trim((string) $data['notes']) !== '' ? trim((string) $data['notes']) : null;
        $salesOrderId = isset($data['sales_order_id']) && is_string($data['sales_order_id']) && trim($data['sales_order_id']) !== '' ? trim($data['sales_order_id']) : null;
        $workspaceTimezone = $this->arSupport->resolveWorkspaceTimezone($tenant, $branch);
        $paymentDate = isset($data['payment_date']) && is_string($data['payment_date']) && trim($data['payment_date']) !== ''
            ? Carbon::parse($data['payment_date'], $workspaceTimezone)->toDateString()
            : now($workspaceTimezone)->toDateString();

        try {
            return DB::transaction(function () use (
                $tenant,
                $branch,
                $actor,
                $data,
                $allocations,
                $receivedAmount,
                $allocatedTotal,
                $unallocatedAmount,
                $receiptType,
                $salesOrderId,
                $paymentDate,
                $reference,
                $notes,
                $isBm,
                $ownerApproved,
                $ipAddress,
            ): array {
                $customer = Customer::query()->where('tenant_id', $tenant->id)->lockForUpdate()->find($data['customer_id']);
                if (! $customer instanceof Customer) {
                    throw new CustomerReceiptAbortException($this->error(Response::HTTP_NOT_FOUND, 'CUSTOMER_NOT_FOUND', 'Customer not found.'));
                }

                $account = $this->arSupport->findActiveCashBankAccount($tenant, $branch, $data['cash_bank_account_id'], lockForUpdate: true);
                if (! $account instanceof CashBankAccount) {
                    throw new CustomerReceiptAbortException($this->error(Response::HTTP_UNPROCESSABLE_ENTITY, 'INVALID_CASH_BANK_ACCOUNT', 'Selected active Cash/Bank account was not found in this branch.'));
                }

                $linkedOrder = $this->resolveLinkedSalesOrder($tenant, $branch, $actor, $customer, $salesOrderId, $isBm);
                $locked = $this->allocationHelper->lockAndValidateInvoices($tenant, $branch, $actor, $customer, $allocations, $ownerApproved);
                $ownerApproved = $locked['owner_approved'];

                $account->forceFill(['balance' => number_format(round((float) $account->balance + $receivedAmount, 4), 4, '.', '')])->save();

                $receiptId = Uuid::v7()->toRfc4122();
                $receiptNumber = $this->numberGenerator->next($tenant->id, 'ar_receipts', 'receipt_number', 'RCV');

                $journalEntry = $this->ledgerPoster->post(
                    $tenant,
                    $branch->id,
                    $actor,
                    $customer,
                    $account,
                    $linkedOrder,
                    $receiptId,
                    $receiptNumber,
                    $receiptType,
                    $paymentDate,
                    $reference,
                    $receivedAmount,
                    $unallocatedAmount,
                    $allocations,
                    $locked['invoices'],
                );

                $now = now();
                $receipt = ArReceipt::create([
                    'id' => $receiptId,
                    'tenant_id' => $tenant->id,
                    'branch_id' => $branch->id,
                    'customer_id' => $customer->id,
                    'sales_order_id' => $linkedOrder?->id,
                    'receipt_number' => $receiptNumber,
                    'receipt_type' => $receiptType,
                    'cash_bank_account_id' => $account->id,
                    'payment_date' => $paymentDate,
                    'transfer_reference' => $reference,
                    'payment_proof_attachment_key' => is_string($data['payment_proof_attachment_key'] ?? null)
                        ? $data['payment_proof_attachment_key']
                        : null,
                    'received_amount' => number_format($receivedAmount, 4, '.', ''),
                    'allocated_amount' => number_format($allocatedTotal, 4, '.', ''),
                    'refunded_amount' => '0.0000',
                    'unallocated_amount' => number_format($unallocatedAmount, 4, '.', ''),
                    'status' => 'POSTED',
                    'journal_entry_id' => $journalEntry->id,
                    'verified_by' => $actor->id,
                    'verified_at' => $now,
                    'notes' => $notes,
                    'is_sample_data' => (bool) $customer->is_sample_data,
                ]);

                $allocationSummary = $this->allocationHelper->applyAllocationsAndSyncOrders($tenant, $branch, $actor, $receipt, $account, $reference, $now, $allocations, $locked['invoices']);

                $this->auditLogger->logTenantEvent(
                    tenantId: $tenant->id,
                    branchId: $branch->id,
                    actorId: $actor->id,
                    eventType: 'CUSTOMER_RECEIPT_POSTED',
                    targetType: 'ar_receipt',
                    targetId: $receipt->id,
                    auditMetadata: [
                        'receipt_number' => $receiptNumber,
                        'receipt_type' => $receiptType,
                        'customer_id' => $customer->id,
                        'sales_order_id' => $linkedOrder?->id,
                        'received_amount' => $receivedAmount,
                        'allocated_amount' => $allocatedTotal,
                        'unallocated_amount' => $unallocatedAmount,
                        'allocations' => $allocationSummary,
                        'journal_entry_id' => $journalEntry->id,
                        'transfer_reference' => $reference,
                        'owner_approved' => $ownerApproved,
                    ],
                    ipAddress: $ipAddress,
                );

                return [
                    'ok' => true,
                    'receipt' => $receipt->fresh(['branch', 'customer', 'cashBankAccount', 'verifier', 'salesOrder:id,so_number,status,total_amount', 'journalEntry:id,journal_number,posting_date', 'allocations.salesInvoice:id,invoice_number,status,total_amount,paid_amount,credited_amount,due_date']),
                    'owner_approved' => $ownerApproved,
                ];
            });
        } catch (DomainBlockException $e) {
            return ['ok' => false, 'status' => $e->httpStatus, 'block' => $e->payload];
        } catch (CustomerReceiptAbortException $e) {
            return $e->failure;
        }
    }

    /**
     * @param  array<string, mixed>  $data
     * @param  list<array{sales_invoice_id: string, amount: float}>  $allocations
     * @return string|array{ok: false, status: int, error: string, message: string}
     */
    private function resolveReceiptType(array $data, array $allocations, float $unallocatedAmount): string|array
    {
        $requestedType = strtoupper(trim((string) ($data['receipt_type'] ?? '')));
        $allowOverpayment = (bool) ($data['allow_overpayment'] ?? false);

        if ($allocations === []) {
            if ($requestedType !== 'CUSTOMER_DEPOSIT' && ! $allowOverpayment) {
                return $this->error(Response::HTTP_UNPROCESSABLE_ENTITY, 'DEPOSIT_CONFIRMATION_REQUIRED', 'A receipt with no invoice allocations must be marked as Customer Deposit (CUSTOMER_DEPOSIT) or explicitly confirmed as Customer Credit (2115).');
            }

            return 'CUSTOMER_DEPOSIT';
        }

        if ($unallocatedAmount > 0.0001 && ! $allowOverpayment) {
            return $this->error(
                Response::HTTP_UNPROCESSABLE_ENTITY,
                'OVERPAYMENT_CONFIRMATION_REQUIRED',
                sprintf('Receipt amount exceeds total invoice allocations by Rp %s. Explicit overpayment confirmation is required to post surplus into Customer Credit Liability (2115).', number_format($unallocatedAmount, 0, ',', '.')),
            );
        }

        return count($allocations) >= 2 ? 'MULTI_INVOICE' : 'INVOICE_PAYMENT';
    }

    /**
     * @return array{ok: true, owner_approved: bool}|array{ok: false, failure: array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}}
     */
    private function evaluateBranchManagerAuthority(Tenant $tenant, Branch $branch, bool $isBm, float $receivedAmount): array
    {
        if (! $isBm) {
            return ['ok' => true, 'owner_approved' => false];
        }
        if ($tenant->sod_profile === 'STRICT' && $this->roleDirectory->hasActiveAccountant($tenant->id, $branch->id)) {
            return ['ok' => false, 'failure' => $this->error(Response::HTTP_FORBIDDEN, 'ACCOUNTANT_VERIFIER_REQUIRED', 'Customer receipts and AR settlements must be verified by an independent Branch Accountant.')];
        }

        $rule = $this->approvalWorkflow->resolveRule($tenant->id, 'SALES_INVOICE');
        $managerLimit = $rule !== null ? (float) $rule->manager_limit : ApprovalWorkflowService::DEFAULT_MANAGER_LIMIT;
        if ($receivedAmount > $managerLimit) {
            return [
                'ok' => false,
                'failure' => [
                    'ok' => false,
                    'status' => Response::HTTP_FORBIDDEN,
                    'block' => new StructuredBlockPayload(ruleCode: RuleCode::MANAGER_LIMIT_EXCEEDED, responseCategory: RuleCode::MANAGER_LIMIT_EXCEEDED->category(), i18nKey: 'sod.error.manager_limit', userMessage: 'Customer receipt exceeds Branch Manager limit and must be verified by Tenant Admin.', nextStepActor: 'TENANT_ADMIN'),
                ],
            ];
        }

        return ['ok' => true, 'owner_approved' => $tenant->sod_profile === 'LIGHT'];
    }

    private function resolveLinkedSalesOrder(Tenant $tenant, Branch $branch, User $actor, Customer $customer, ?string $salesOrderId, bool $isBm): ?SalesOrder
    {
        if ($salesOrderId === null) {
            return null;
        }
        $linkedOrder = SalesOrder::query()->where('tenant_id', $tenant->id)->find($salesOrderId);
        if (! $linkedOrder instanceof SalesOrder || $linkedOrder->branch_id !== $branch->id || $linkedOrder->customer_id !== $customer->id || $linkedOrder->status === 'CANCELLED') {
            throw new CustomerReceiptAbortException($this->error(Response::HTTP_UNPROCESSABLE_ENTITY, 'INVALID_SALES_ORDER', 'Linked Sales Order must exist, belong to the selected customer and branch, and not be cancelled.'));
        }
        if ($isBm && $tenant->sod_profile === 'STRICT' && $linkedOrder->approved_by === $actor->id) {
            throw new DomainBlockException(
                new StructuredBlockPayload(ruleCode: RuleCode::SOD_NO_INDEPENDENT_CHECKER, responseCategory: RuleCode::SOD_NO_INDEPENDENT_CHECKER->category(), i18nKey: 'sod.error.no_checker', userMessage: 'In Strict SoD profile, a Branch Manager who approved the Sales Order cannot also verify a customer deposit against it.', nextStepActor: 'TENANT_ADMIN', auditMetadata: ['sales_order_id' => $linkedOrder->id]),
                Response::HTTP_FORBIDDEN,
            );
        }

        return $linkedOrder;
    }

    /** @return array{ok: false, status: int, error: string, message: string} */
    private function error(int $status, string $error, string $message): array
    {
        return ['ok' => false, 'status' => $status, 'error' => $error, 'message' => $message];
    }
}
