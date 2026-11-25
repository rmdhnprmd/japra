<?php

declare(strict_types=1);

namespace App\Actions\Sales;

use App\Data\StructuredBlockPayload;
use App\Enums\RuleCode;
use App\Exceptions\DomainBlockException;
use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\CashBankAccount;
use App\Models\SalesInvoice;
use App\Models\SalesOrder;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\Rbac\BranchRoleDirectoryService;
use App\Services\SecurityAuditLogger;
use App\Services\Sod\SodRuleEngine;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Verifies Accounts Receivable (AR) customer settlements with strict SoD enforcement (PRD 03 §6.4.1 & PRD 10 rows 44-46).
 */
final class VerifyArAction
{
    public function __construct(
        private readonly LedgerPostingService $ledger,
        private readonly SodRuleEngine $sodEngine,
        private readonly BranchRoleDirectoryService $roleDirectory,
        private readonly ApprovalWorkflowService $approvalWorkflow,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, invoice: SalesInvoice, owner_approved: bool}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function verify(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        SalesInvoice $invoice,
        array $data,
        ?string $ipAddress = null,
    ): array {
        if ($invoice->branch_id !== $branch->id) {
            return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $this->sodEngine->branchContextMismatch($branch->id, $invoice->branch_id)];
        }

        if (! in_array($invoice->status, ['ISSUED', 'PARTIALLY_PAID'], true)) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'INVOICE_NOT_VERIFIABLE',
                'message' => "Invoice {$invoice->invoice_number} in status {$invoice->status} cannot verify AR settlement.",
            ];
        }

        // Anti-Self-Action: maker of manual invoice cannot verify AR on own invoice
        if ($invoice->created_by === $actor->id) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => $this->sodEngine->selfApprovalGuard($invoice->created_by, $actor->id),
            ];
        }

        $invoice->loadMissing('salesOrder');
        $openBalance = max(0.0, round((float) $invoice->total_amount - (float) $invoice->paid_amount - (float) $invoice->credited_amount, 4));
        $payAmount = isset($data['amount']) ? round((float) $data['amount'], 4) : $openBalance;

        if ($payAmount <= 0.0 || $payAmount > ($openBalance + 0.0001)) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'INVALID_AR_AMOUNT',
                'message' => sprintf('Payment amount (Rp %s) must be > 0 and <= open AR balance (Rp %s).', number_format($payAmount, 0, ',', '.'), number_format($openBalance, 0, ',', '.')),
            ];
        }

        $actor->loadMissing('roles');
        $isBm = ! $actor->isTenantAdmin() && $actor->hasRole('BRANCH_MANAGER') && ! $actor->hasRole('ACCOUNTANT');
        $ownerApproved = false;

        if ($isBm) {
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

            $ownerApproved = $tenant->sod_profile === 'LIGHT';
        }

        try {
            $updated = DB::transaction(function () use ($tenant, $branch, $actor, $invoice, $data, $payAmount, $ownerApproved, $ipAddress): SalesInvoice {
                $account = CashBankAccount::query()
                    ->where('tenant_id', $tenant->id)
                    ->where('branch_id', $branch->id)
                    ->lockForUpdate()
                    ->find($data['cash_bank_account_id']);

                if (! $account instanceof CashBankAccount) {
                    throw new \InvalidArgumentException('Selected Cash/Bank account was not found in this branch.');
                }

                return $this->applyVerifiedSettlement(
                    tenant: $tenant,
                    actor: $actor,
                    invoice: $invoice,
                    account: $account,
                    payAmount: $payAmount,
                    paymentDate: (string) ($data['payment_date'] ?? now()->toDateString()),
                    reference: (string) $data['transfer_reference'],
                    notes: $data['notes'] ?? null,
                    ownerApproved: $ownerApproved,
                    ipAddress: $ipAddress,
                );
            });
        } catch (DomainBlockException $e) {
            return ['ok' => false, 'status' => $e->httpStatus, 'block' => $e->payload];
        } catch (\InvalidArgumentException $e) {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'INVALID_CASH_BANK_ACCOUNT', 'message' => $e->getMessage()];
        }

        return ['ok' => true, 'invoice' => $updated, 'owner_approved' => $ownerApproved];
    }

    /**
     * Escalates AR Verification to Tenant Admin Approval Inbox when no independent branch verifier is available.
     *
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
        $openBalance = max(0.0, round((float) $invoice->total_amount - (float) $invoice->paid_amount - (float) $invoice->credited_amount, 4));
        $payAmount = isset($data['amount']) ? round((float) $data['amount'], 4) : $openBalance;

        $res = $this->approvalWorkflow->submit($tenant, $actor, $branch, [
            'subject_type' => 'AR_VERIFICATION',
            'subject_id' => $invoice->id,
            'subject_reference' => $invoice->invoice_number,
            'subject_summary' => "AR Settlement Verification for {$invoice->invoice_number}",
            'amount' => $payAmount,
        ], $ipAddress);

        if (! $res['ok']) {
            return ['ok' => false, 'status' => $res['status'], 'block' => $res['block']];
        }

        /** @var ApprovalItem $item */
        $item = $res['item'];
        $item->forceFill([
            'tier_level' => 2,
            'status' => 'ESCALATED',
            'rule_code' => RuleCode::SOD_NO_INDEPENDENT_CHECKER->value,
            'action_payload' => [
                'amount' => $payAmount,
                'cash_bank_account_id' => $data['cash_bank_account_id'] ?? null,
                'payment_date' => $data['payment_date'] ?? now()->toDateString(),
                'transfer_reference' => $data['transfer_reference'] ?? null,
                'notes' => $data['notes'] ?? null,
            ],
        ])->save();

        return ['ok' => true, 'approval_item' => $item->fresh(['branch', 'maker', 'decider'])];
    }

    public function applyVerifiedSettlement(
        Tenant $tenant,
        User $actor,
        SalesInvoice $invoice,
        CashBankAccount $account,
        float $payAmount,
        string $paymentDate,
        string $reference,
        ?string $notes = null,
        bool $ownerApproved = false,
        ?string $ipAddress = null,
    ): SalesInvoice {
        $account->forceFill([
            'balance' => number_format(round((float) $account->balance + $payAmount, 4), 4, '.', ''),
        ])->save();

        $newPaid = round((float) $invoice->paid_amount + $payAmount, 4);
        $totalSettled = round($newPaid + (float) $invoice->credited_amount, 4);
        $fullyPaid = ($totalSettled + 0.0001) >= (float) $invoice->total_amount;

        $invoice->forceFill([
            'paid_amount' => number_format($newPaid, 4, '.', ''),
            'status' => $fullyPaid ? 'PAID' : 'PARTIALLY_PAID',
            'ar_verified_by' => $actor->id,
            'ar_verified_at' => now(),
            'ar_payment_reference' => $reference,
            'ar_cash_bank_account_id' => $account->id,
        ])->save();

        if ($invoice->sales_order_id !== null) {
            SalesOrder::query()
                ->where('tenant_id', $tenant->id)
                ->where('id', $invoice->sales_order_id)
                ->update(['status' => $fullyPaid ? 'PAID' : 'PARTIALLY_PAID']);
        }

        $this->ledger->post(
            tenantId: $tenant->id,
            branchId: $invoice->branch_id,
            actorId: $actor->id,
            sourceType: 'AR_RECEIPT',
            sourceId: $invoice->id,
            description: "AR Verification {$invoice->invoice_number} ({$reference})",
            lines: [
                ['coa_id' => $account->coa_id, 'debit' => $payAmount, 'memo' => "Cash/Bank receipt {$invoice->invoice_number}"],
                ['coa_code' => SystemCoaCatalog::AR, 'credit' => $payAmount, 'memo' => "AR settlement {$invoice->invoice_number}"],
            ],
            postingDate: Carbon::parse($paymentDate),
        );

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: $invoice->branch_id,
            actorId: $actor->id,
            eventType: 'AR_VERIFIED',
            targetType: 'sales_invoice',
            targetId: $invoice->id,
            auditMetadata: [
                'invoice_number' => $invoice->invoice_number,
                'amount' => $payAmount,
                'cash_bank_account' => $account->name,
                'transfer_reference' => $reference,
                'owner_approved' => $ownerApproved,
                'notes' => $notes,
            ],
            ipAddress: $ipAddress,
        );

        return $invoice->fresh(['branch', 'customer', 'salesOrder', 'creator', 'verifier', 'lines']);
    }
}

