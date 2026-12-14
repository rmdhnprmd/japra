<?php

declare(strict_types=1);

namespace App\Actions\Sales;

use App\Data\StructuredBlockPayload;
use App\Enums\RuleCode;
use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\CashBankAccount;
use App\Models\SalesInvoice;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Approvals\ApprovalWorkflowService;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Escalates AR Verification to the Tenant Admin Approval Inbox when no independent branch verifier is available.
 */
final class ArEscalationHandler
{
    public function __construct(
        private readonly ArVerificationSupport $arSupport,
        private readonly ApprovalWorkflowService $approvalWorkflow,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, approval_item: ApprovalItem}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function requestEscalatedVerification(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        SalesInvoice $invoice,
        array $data,
        ?string $ipAddress = null,
    ): array {
        $guard = $this->arSupport->ensureBranchAndVerifiableStatus($branch, $invoice, 'escalate AR verification');
        if ($guard !== null) {
            return $guard;
        }

        $requestedPayAmount = isset($data['amount']) ? round((float) $data['amount'], 4) : null;
        $allowOverpayment = (bool) ($data['allow_overpayment'] ?? false);
        $amountCheck = $this->arSupport->validatePayAmount($invoice, $requestedPayAmount, $allowOverpayment);
        if (! $amountCheck['ok']) {
            return $amountCheck;
        }

        $workspaceTimezone = $this->arSupport->resolveWorkspaceTimezone($tenant, $branch);
        $paymentDate = now($workspaceTimezone)->toDateString();

        if (isset($data['payment_date']) && $data['payment_date'] !== '') {
            try {
                $paymentDate = Carbon::parse((string) $data['payment_date'], $workspaceTimezone)->toDateString();
            } catch (\Throwable) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'INVALID_PAYMENT_DATE',
                    'message' => 'Payment date must be a valid calendar date.',
                ];
            }
        }

        $transferReference = is_string($data['transfer_reference'] ?? null)
            ? (trim($data['transfer_reference']) !== '' ? trim($data['transfer_reference']) : null)
            : null;
        $requestedAccountId = isset($data['cash_bank_account_id']) && $data['cash_bank_account_id'] !== ''
            ? (string) $data['cash_bank_account_id']
            : null;

        return DB::transaction(function () use (
            $tenant,
            $branch,
            $actor,
            $invoice,
            $data,
            $paymentDate,
            $transferReference,
            $requestedAccountId,
            $requestedPayAmount,
            $allowOverpayment,
            $ipAddress,
        ): array {
            $lockedInvoice = SalesInvoice::query()
                ->where('tenant_id', $tenant->id)
                ->lockForUpdate()
                ->find($invoice->id);

            if (! $lockedInvoice instanceof SalesInvoice) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_NOT_FOUND,
                    'error' => 'INVOICE_NOT_FOUND',
                    'message' => 'Sales Invoice not found.',
                ];
            }

            $lockedGuard = $this->arSupport->ensureBranchAndVerifiableStatus($branch, $lockedInvoice, 'escalate AR verification');
            if ($lockedGuard !== null) {
                return $lockedGuard;
            }

            $hasActiveEscalation = ApprovalItem::query()
                ->where('tenant_id', $tenant->id)
                ->where('subject_type', 'AR_VERIFICATION')
                ->where('subject_id', $lockedInvoice->id)
                ->whereIn('status', ['PENDING', 'ESCALATED', 'REQUEST_CHANGES'])
                ->exists();

            if ($hasActiveEscalation) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_CONFLICT,
                    'error' => 'AR_VERIFICATION_ALREADY_PENDING',
                    'message' => "Sales Invoice {$lockedInvoice->invoice_number} already has an active AR Verification escalation awaiting review.",
                ];
            }

            $lockedAmountCheck = $this->arSupport->validatePayAmount($lockedInvoice, $requestedPayAmount, $allowOverpayment);
            if (! $lockedAmountCheck['ok']) {
                return $lockedAmountCheck;
            }

            if ($requestedAccountId !== null) {
                $activeAccount = $this->arSupport->findActiveCashBankAccount($tenant, $branch, $requestedAccountId);
                if (! $activeAccount instanceof CashBankAccount) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                        'error' => 'INVALID_CASH_BANK_ACCOUNT',
                        'message' => 'Selected active Cash/Bank account was not found in this branch.',
                    ];
                }
            }

            $res = $this->approvalWorkflow->submit($tenant, $actor, $branch, [
                'subject_type' => 'AR_VERIFICATION',
                'subject_id' => $lockedInvoice->id,
                'subject_reference' => $lockedInvoice->invoice_number,
                'subject_summary' => "AR Settlement Verification for {$lockedInvoice->invoice_number}",
                'amount' => $lockedAmountCheck['pay_amount'],
                'force_tier_level' => 2,
                'force_rule_code' => RuleCode::SOD_NO_INDEPENDENT_CHECKER->value,
                'action_payload' => [
                    'amount' => $lockedAmountCheck['pay_amount'],
                    'cash_bank_account_id' => $requestedAccountId,
                    'payment_date' => $paymentDate,
                    'transfer_reference' => $transferReference,
                    'payment_proof_attachment_key' => is_string($data['payment_proof_attachment_key'] ?? null)
                        ? $data['payment_proof_attachment_key']
                        : null,
                    'notes' => $data['notes'] ?? null,
                    'allow_overpayment' => $allowOverpayment,
                ],
            ], $ipAddress);

            if (! $res['ok']) {
                return ['ok' => false, 'status' => $res['status'], 'block' => $res['block']];
            }

            return ['ok' => true, 'approval_item' => $res['item']];
        });
    }
}
