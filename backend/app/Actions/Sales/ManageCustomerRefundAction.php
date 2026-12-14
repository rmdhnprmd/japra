<?php

declare(strict_types=1);

namespace App\Actions\Sales;

use App\Data\StructuredBlockPayload;
use App\Exceptions\DomainBlockException;
use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\CashBankAccount;
use App\Models\Customer;
use App\Models\CustomerRefund;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\Sales\CustomerCreditPoolService;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\DocumentNumberGenerator;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Orchestrates Customer Overpayment Liability (2115) refund requests and delegates
 * Approval Inbox outcome execution & cancellation to CustomerRefundDisbursementHandler.
 */
final class ManageCustomerRefundAction
{
    public function __construct(
        private readonly CustomerCreditPoolService $creditPool,
        private readonly ApprovalWorkflowService $approvalWorkflow,
        private readonly SecurityAuditLogger $auditLogger,
        private readonly ArVerificationSupport $arSupport,
        private readonly DocumentNumberGenerator $numberGenerator,
        private readonly CustomerRefundDisbursementHandler $disbursementHandler,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, refund: CustomerRefund, approval_item: ApprovalItem}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function requestRefund(Tenant $tenant, Branch $branch, User $actor, Customer $customer, array $data, ?string $ipAddress = null): array
    {
        $amount = round((float) $data['amount'], 4);
        if ($amount <= 0.0) {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'INVALID_REFUND_AMOUNT', 'message' => 'Customer refund amount must be greater than 0.'];
        }

        $reason = trim((string) ($data['reason'] ?? ''));
        if ($reason === '') {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'REFUND_REASON_REQUIRED', 'message' => 'A refund reason is required for audit compliance.'];
        }

        $workspaceTimezone = $this->arSupport->resolveWorkspaceTimezone($tenant, $branch);
        $refundDate = isset($data['refund_date']) && $data['refund_date'] !== ''
            ? Carbon::parse((string) $data['refund_date'], $workspaceTimezone)->toDateString()
            : now($workspaceTimezone)->toDateString();
        $transferReference = is_string($data['transfer_reference'] ?? null) && trim($data['transfer_reference']) !== '' ? trim($data['transfer_reference']) : null;
        $paymentProofAttachmentKey = is_string($data['payment_proof_attachment_key'] ?? null) && trim($data['payment_proof_attachment_key']) !== ''
            ? trim($data['payment_proof_attachment_key'])
            : null;
        $notes = is_string($data['notes'] ?? null) && trim($data['notes']) !== '' ? trim($data['notes']) : null;

        try {
            return DB::transaction(function () use ($tenant, $branch, $actor, $customer, $data, $amount, $refundDate, $transferReference, $paymentProofAttachmentKey, $reason, $notes, $ipAddress): array {
                $lockedCustomer = Customer::withTrashed()->where('tenant_id', $tenant->id)->lockForUpdate()->find($customer->id);
                if (! $lockedCustomer instanceof Customer || $lockedCustomer->deleted_at !== null) {
                    return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'CUSTOMER_UNAVAILABLE', 'message' => 'Active customer not found for refund request.'];
                }

                $balances = $this->creditPool->creditBalanceForCustomer($tenant->id, $lockedCustomer->id, $branch->id);
                if ($amount > ($balances['available_credit'] + 0.0001)) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                        'error' => 'INSUFFICIENT_CUSTOMER_CREDIT',
                        'message' => sprintf('Refund amount (Rp %s) exceeds available customer credit (2115) in %s (Rp %s; reserved: Rp %s).', number_format($amount, 0, ',', '.'), $branch->name, number_format($balances['available_credit'], 0, ',', '.'), number_format($balances['reserved_credit'], 0, ',', '.')),
                    ];
                }

                $account = $this->arSupport->findActiveCashBankAccount($tenant, $branch, $data['cash_bank_account_id'], lockForUpdate: true);
                if (! $account instanceof CashBankAccount) {
                    return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'INVALID_CASH_BANK_ACCOUNT', 'message' => 'Selected active Cash/Bank account was not found in this branch.'];
                }

                $accountBalance = round((float) $account->balance, 4);
                if (($accountBalance + 0.0001) < $amount) {
                    return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'INSUFFICIENT_CASH_BANK_BALANCE', 'message' => sprintf('Insufficient balance in %s (available: Rp %s, required: Rp %s).', $account->name, number_format($accountBalance, 0, ',', '.'), number_format($amount, 0, ',', '.'))];
                }

                $refundNumber = $this->numberGenerator->next($tenant->id, 'customer_refunds', 'refund_number', 'RFD');
                $refund = CustomerRefund::create([
                    'id' => Uuid::v7()->toRfc4122(),
                    'tenant_id' => $tenant->id,
                    'branch_id' => $branch->id,
                    'customer_id' => $lockedCustomer->id,
                    'refund_number' => $refundNumber,
                    'cash_bank_account_id' => $account->id,
                    'amount' => number_format($amount, 4, '.', ''),
                    'refund_date' => $refundDate,
                    'transfer_reference' => $transferReference,
                    'payment_proof_attachment_key' => $paymentProofAttachmentKey,
                    'reason' => $reason,
                    'notes' => $notes,
                    'status' => 'PENDING_APPROVAL',
                    'requested_by' => $actor->id,
                    'is_sample_data' => (bool) $lockedCustomer->is_sample_data,
                ]);

                $approvalResult = $this->approvalWorkflow->submit($tenant, $actor, $branch, [
                    'subject_type' => 'CUSTOMER_REFUND',
                    'subject_id' => $refund->id,
                    'subject_reference' => $refund->refund_number,
                    'subject_summary' => "Customer Credit Refund {$refund->refund_number} ({$lockedCustomer->name})",
                    'amount' => $amount,
                    'action_payload' => ['customer_id' => $lockedCustomer->id, 'customer_name' => $lockedCustomer->name, 'cash_bank_account_id' => $account->id, 'amount' => $amount, 'refund_date' => $refundDate, 'transfer_reference' => $transferReference, 'payment_proof_attachment_key' => $paymentProofAttachmentKey, 'reason' => $reason, 'notes' => $notes],
                ], $ipAddress);

                if (! $approvalResult['ok']) {
                    throw new DomainBlockException($approvalResult['block'], $approvalResult['status']);
                }

                $approvalItem = $approvalResult['item'];
                $refund->forceFill(['approval_item_id' => $approvalItem->id])->save();

                $this->auditLogger->logTenantEvent(
                    tenantId: $tenant->id,
                    branchId: $branch->id,
                    actorId: $actor->id,
                    eventType: 'CUSTOMER_REFUND_REQUESTED',
                    targetType: 'customer_refund',
                    targetId: $refund->id,
                    auditMetadata: ['refund_number' => $refund->refund_number, 'customer_id' => $lockedCustomer->id, 'customer_name' => $lockedCustomer->name, 'amount' => $amount, 'cash_bank_account_id' => $account->id, 'cash_bank_account_name' => $account->name, 'approval_item_id' => $approvalItem->id, 'reason' => $reason],
                    ipAddress: $ipAddress,
                );

                return ['ok' => true, 'refund' => $refund->fresh(['branch', 'customer', 'cashBankAccount', 'requester']), 'approval_item' => $approvalItem];
            });
        } catch (DomainBlockException $e) {
            return ['ok' => false, 'status' => $e->httpStatus, 'block' => $e->payload];
        }
    }

    public function applyApprovalOutcome(ApprovalItem $item, string $outcome, User $actor, ?string $ipAddress = null): void
    {
        $this->disbursementHandler->applyApprovalOutcome($item, $outcome, $actor, $ipAddress);
    }

    /**
     * @return array{ok: true, refund: CustomerRefund}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function cancelPendingRefund(Tenant $tenant, Branch $branch, User $actor, CustomerRefund $refund, ?string $ipAddress = null): array
    {
        return $this->disbursementHandler->cancelPendingRefund($tenant, $branch, $actor, $refund, $ipAddress);
    }
}
