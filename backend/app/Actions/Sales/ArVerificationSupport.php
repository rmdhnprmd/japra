<?php

declare(strict_types=1);

namespace App\Actions\Sales;

use App\Data\StructuredBlockPayload;
use App\Enums\RuleCode;
use App\Models\Branch;
use App\Models\CashBankAccount;
use App\Models\SalesInvoice;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\Pdf\A4PdfHelper;
use App\Services\Rbac\BranchRoleDirectoryService;
use App\Services\Sod\SodRuleEngine;
use Symfony\Component\HttpFoundation\Response;

/**
 * Shared branch, status, open-balance, cash-bank lookup, and SoD guards for AR verification.
 */
final class ArVerificationSupport
{
    public function __construct(
        private readonly SodRuleEngine $sodEngine,
        private readonly BranchRoleDirectoryService $roleDirectory,
        private readonly ApprovalWorkflowService $approvalWorkflow,
    ) {}

    /**
     * @return array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}|null
     */
    public function ensureBranchAndVerifiableStatus(Branch $branch, SalesInvoice $invoice, string $actionVerb): ?array
    {
        if ($invoice->branch_id !== $branch->id) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => $this->sodEngine->branchContextMismatch($branch->id, $invoice->branch_id),
            ];
        }

        if (! in_array($invoice->status, ['ISSUED', 'PARTIALLY_PAID'], true)) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'INVOICE_NOT_VERIFIABLE',
                'message' => "Invoice {$invoice->invoice_number} in status {$invoice->status} cannot {$actionVerb}.",
            ];
        }

        return null;
    }

    /**
     * @return array{ok: true, pay_amount: float, allocated_amount: float, overpayment_amount: float}|array{ok: false, status: int, error: string, message: string}
     */
    public function validatePayAmount(
        SalesInvoice $invoice,
        ?float $requestedAmount,
        bool $allowOverpayment = false,
    ): array {
        $openBalance = max(
            0.0,
            round((float) $invoice->total_amount - (float) $invoice->paid_amount - (float) $invoice->credited_amount, 4),
        );
        $payAmount = $requestedAmount !== null ? round($requestedAmount, 4) : $openBalance;

        if ($payAmount <= 0.0) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'INVALID_AR_AMOUNT',
                'message' => sprintf(
                    'Payment amount (Rp %s) must be greater than 0 (open AR balance: Rp %s).',
                    number_format($payAmount, 0, ',', '.'),
                    number_format($openBalance, 0, ',', '.'),
                ),
            ];
        }

        if ($payAmount > ($openBalance + 0.0001) && ! $allowOverpayment) {
            $overpayment = max(0.0, round($payAmount - $openBalance, 4));

            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'INVALID_AR_AMOUNT',
                'message' => sprintf(
                    'Payment amount (Rp %s) exceeds open AR balance (Rp %s) by Rp %s. Explicit overpayment confirmation is required to record surplus into Customer Overpayment Liability (2115).',
                    number_format($payAmount, 0, ',', '.'),
                    number_format($openBalance, 0, ',', '.'),
                    number_format($overpayment, 0, ',', '.'),
                ),
            ];
        }

        $allocatedAmount = min($payAmount, $openBalance);
        $overpaymentAmount = max(0.0, round($payAmount - $allocatedAmount, 4));

        return [
            'ok' => true,
            'pay_amount' => $payAmount,
            'allocated_amount' => $allocatedAmount,
            'overpayment_amount' => $overpaymentAmount,
        ];
    }

    /**
     * @return array{ok: true, owner_approved: bool}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function evaluateVerifyPermissions(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        SalesInvoice $invoice,
        float $payAmount,
    ): array {
        // Anti-Self-Action: maker of manual invoice cannot verify AR on own invoice
        if ($invoice->created_by === $actor->id) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => $this->sodEngine->selfApprovalGuard($invoice->created_by, $actor->id),
            ];
        }

        $invoice->loadMissing('salesOrder');
        $actor->loadMissing('roles');
        $isBm = ! $actor->isTenantAdmin() && $actor->hasRole('BRANCH_MANAGER') && ! $actor->hasRole('ACCOUNTANT');

        if (! $isBm) {
            return ['ok' => true, 'owner_approved' => false];
        }

        $bmApprovedParentSo = $invoice->salesOrder?->approved_by === $actor->id;

        if ($tenant->sod_profile === 'STRICT' && $bmApprovedParentSo) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => new StructuredBlockPayload(
                    ruleCode: RuleCode::SOD_NO_INDEPENDENT_CHECKER,
                    responseCategory: RuleCode::SOD_NO_INDEPENDENT_CHECKER->category(),
                    i18nKey: 'sod.error.no_checker',
                    userMessage: 'In Strict SoD profile, a Branch Manager who approved the Sales Order cannot also verify AR settlement. Escalate to Accountant or Tenant Admin.',
                    nextStepActor: 'TENANT_ADMIN',
                    auditMetadata: ['sales_invoice_id' => $invoice->id, 'sales_order_id' => $invoice->sales_order_id],
                ),
            ];
        }

        $rule = $this->approvalWorkflow->resolveRule($tenant->id, 'SALES_INVOICE');
        $managerLimit = $rule !== null ? (float) $rule->manager_limit : ApprovalWorkflowService::DEFAULT_MANAGER_LIMIT;

        if ($tenant->sod_profile === 'STRICT' && $this->roleDirectory->hasActiveAccountant($tenant->id, $branch->id)) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'error' => 'ACCOUNTANT_VERIFIER_REQUIRED',
                'message' => 'AR verification must be executed by an independent Branch Accountant.',
            ];
        }

        if ($payAmount > $managerLimit) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => new StructuredBlockPayload(
                    ruleCode: RuleCode::MANAGER_LIMIT_EXCEEDED,
                    responseCategory: RuleCode::MANAGER_LIMIT_EXCEEDED->category(),
                    i18nKey: 'sod.error.manager_limit',
                    userMessage: 'AR settlement exceeds Branch Manager limit and must be verified by Tenant Admin.',
                    nextStepActor: 'TENANT_ADMIN',
                ),
            ];
        }

        return ['ok' => true, 'owner_approved' => $tenant->sod_profile === 'LIGHT'];
    }

    public function resolveWorkspaceTimezone(Tenant $tenant, Branch $branch): string
    {
        return A4PdfHelper::resolveWorkspaceTimezone($branch->timezone, $tenant->default_timezone);
    }

    public function findActiveCashBankAccount(
        Tenant $tenant,
        Branch $branch,
        mixed $accountId,
        bool $lockForUpdate = false,
    ): ?CashBankAccount {
        $query = CashBankAccount::query()
            ->where('tenant_id', $tenant->id)
            ->where('branch_id', $branch->id)
            ->where('is_active', true);

        if ($lockForUpdate) {
            $query->lockForUpdate();
        }

        return $query->find($accountId);
    }
}
