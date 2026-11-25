<?php

declare(strict_types=1);

namespace App\Actions\Finance;

use App\Data\StructuredBlockPayload;
use App\Enums\RuleCode;
use App\Exceptions\DomainBlockException;
use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\CashBankAccount;
use App\Models\SupplierBill;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\ApSodRoutingService;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\SecurityAuditLogger;
use App\Services\Sod\SodRuleEngine;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Executes Accounts Payable (AP) Cash/Bank disbursements across 4 SoD paths and
 * TA Executive Emergency Settlement via Approval Inbox (PRD 05 §6.7.2 & PRD 10 rows 36-43).
 */
final class PayApAction
{
    public function __construct(
        private readonly ApSodRoutingService $apRouting,
        private readonly LedgerPostingService $ledger,
        private readonly ApprovalWorkflowService $approvalWorkflow,
        private readonly SodRuleEngine $sodEngine,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, bill: SupplierBill, sod_path: string}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function pay(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        SupplierBill $bill,
        array $data,
        ?string $ipAddress = null,
    ): array {
        if ($bill->branch_id !== $branch->id) {
            return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $this->sodEngine->branchContextMismatch($branch->id, $bill->branch_id)];
        }

        if (! in_array($bill->status, ['APPROVED', 'PARTIALLY_PAID'], true)) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'BILL_NOT_PAYABLE',
                'message' => "Supplier Bill {$bill->bill_number} must be APPROVED or PARTIALLY_PAID before payment (current: {$bill->status}).",
            ];
        }

        if ($bill->created_by === $actor->id) {
            return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $this->sodEngine->selfApprovalGuard($bill->created_by, $actor->id)];
        }

        $openAmount = max(0.0, round((float) $bill->total_amount - (float) $bill->paid_amount, 4));
        $payAmount = isset($data['amount']) ? round((float) $data['amount'], 4) : $openAmount;
        if ($payAmount <= 0.0 || $payAmount > ($openAmount + 0.0001)) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'INVALID_AP_PAYMENT_AMOUNT',
                'message' => sprintf('Payment amount (Rp %s) must be > 0 and <= open AP (Rp %s).', number_format($payAmount, 0, ',', '.'), number_format($openAmount, 0, ',', '.')),
            ];
        }

        $path = $this->apRouting->resolvePath($tenant->id, $bill);
        if ($sodError = $this->enforcePaySod($tenant, $actor, $bill, $path, $payAmount)) {
            return $sodError;
        }

        try {
            $updated = DB::transaction(function () use ($tenant, $branch, $actor, $bill, $data, $payAmount, $ipAddress): SupplierBill {
                $account = CashBankAccount::query()
                    ->where('tenant_id', $tenant->id)
                    ->where('branch_id', $branch->id)
                    ->lockForUpdate()
                    ->find($data['cash_bank_account_id']);

                if (! $account instanceof CashBankAccount) {
                    throw new \InvalidArgumentException('Cash/Bank account not found in this branch.');
                }

                return $this->applyPayment(
                    tenant: $tenant,
                    actor: $actor,
                    bill: $bill,
                    account: $account,
                    payAmount: $payAmount,
                    paymentDate: (string) ($data['payment_date'] ?? now()->toDateString()),
                    reference: (string) $data['transfer_reference'],
                    notes: $data['notes'] ?? null,
                    isEmergencyTaSettlement: false,
                    ipAddress: $ipAddress,
                );
            });
        } catch (DomainBlockException $e) {
            return ['ok' => false, 'status' => $e->httpStatus, 'block' => $e->payload];
        } catch (\InvalidArgumentException $e) {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'AP_PAYMENT_BLOCKED', 'message' => $e->getMessage()];
        }

        return ['ok' => true, 'bill' => $updated, 'sod_path' => $path['path_code']];
    }

    /**
     * Submits AP settlement to Tenant Admin Approval Inbox (Executive Emergency Settlement for Paths 2/3/4).
     *
     * @param  array<string, mixed>  $data
     * @return array{ok: true, approval_item: ApprovalItem}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function requestSettlement(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        SupplierBill $bill,
        array $data,
        ?string $ipAddress = null,
    ): array {
        if (! in_array($bill->status, ['APPROVED', 'PARTIALLY_PAID'], true)) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'BILL_NOT_PAYABLE',
                'message' => 'Only APPROVED or PARTIALLY_PAID bills can request TA Executive Emergency Settlement.',
            ];
        }

        $openAmount = max(0.0, round((float) $bill->total_amount - (float) $bill->paid_amount, 4));
        $payAmount = isset($data['amount']) ? round((float) $data['amount'], 4) : $openAmount;

        $res = $this->approvalWorkflow->submit($tenant, $actor, $branch, [
            'subject_type' => 'AP_SETTLEMENT',
            'subject_id' => $bill->id,
            'subject_reference' => $bill->bill_number,
            'subject_summary' => "Executive Emergency Settlement for {$bill->bill_number}",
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
            'action_payload' => ['amount' => $payAmount],
        ])->save();

        $bill->forceFill(['settlement_approval_item_id' => $item->id])->save();

        return ['ok' => true, 'approval_item' => $item->fresh(['branch', 'maker', 'decider'])];
    }

    public function applyPayment(
        Tenant $tenant,
        User $actor,
        SupplierBill $bill,
        CashBankAccount $account,
        float $payAmount,
        string $paymentDate,
        string $reference,
        ?string $notes = null,
        bool $isEmergencyTaSettlement = false,
        ?string $ipAddress = null,
    ): SupplierBill {
        $currentBalance = round((float) $account->balance, 4);
        if ($currentBalance + 0.0001 < $payAmount) {
            throw new \InvalidArgumentException(sprintf(
                'Insufficient balance in %s (available: Rp %s, required: Rp %s).',
                $account->name,
                number_format($currentBalance, 0, ',', '.'),
                number_format($payAmount, 0, ',', '.'),
            ));
        }

        $account->forceFill([
            'balance' => number_format(round($currentBalance - $payAmount, 4), 4, '.', ''),
        ])->save();

        $newPaid = round((float) $bill->paid_amount + $payAmount, 4);
        $fullyPaid = ($newPaid + 0.0001) >= (float) $bill->total_amount;

        $bill->forceFill([
            'paid_amount' => number_format($newPaid, 4, '.', ''),
            'status' => $fullyPaid ? 'PAID' : 'PARTIALLY_PAID',
            'paid_by' => $actor->id,
            'paid_at' => now(),
            'last_payment_reference' => $reference,
            'last_paid_cash_bank_account_id' => $account->id,
        ])->save();

        $this->ledger->post(
            tenantId: $tenant->id,
            branchId: $bill->branch_id,
            actorId: $actor->id,
            sourceType: 'AP_PAYMENT',
            sourceId: $bill->id,
            description: "AP Payment {$bill->bill_number} ({$reference})",
            lines: [
                ['coa_code' => SystemCoaCatalog::AP, 'debit' => $payAmount, 'memo' => "AP settlement {$bill->bill_number}"],
                ['coa_id' => $account->coa_id, 'credit' => $payAmount, 'memo' => "Paid from {$account->name}"],
            ],
            postingDate: Carbon::parse($paymentDate),
        );

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: $bill->branch_id,
            actorId: $actor->id,
            eventType: $isEmergencyTaSettlement ? 'AP_EXECUTIVE_EMERGENCY_SETTLEMENT' : 'AP_PAYMENT_RECORDED',
            targetType: 'supplier_bill',
            targetId: $bill->id,
            auditMetadata: [
                'bill_number' => $bill->bill_number,
                'amount' => $payAmount,
                'cash_bank_account' => $account->name,
                'transfer_reference' => $reference,
                'notes' => $notes,
                'auditor_email_notified' => $isEmergencyTaSettlement ? $tenant->auditor_email : null,
            ],
            ipAddress: $ipAddress,
        );

        return $bill->fresh(['branch', 'supplier', 'purchaseOrder', 'creator', 'verifier', 'approver', 'payer', 'lines']);
    }

    /**
     * @param  array{path_code: string, accountants_in_branch: int}  $path
     * @return array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}|null
     */
    private function enforcePaySod(Tenant $tenant, User $actor, SupplierBill $bill, array $path, float $payAmount): ?array
    {
        if ($actor->isTenantAdmin() && ($tenant->status === 'TRIAL' || $actor->acting_as_bm_branch_id === $bill->branch_id)) {
            return null;
        }

        $actor->loadMissing('roles');
        $isAccountant = $actor->hasRole('ACCOUNTANT');
        $isBm = $actor->hasRole('BRANCH_MANAGER') && ! $isAccountant;

        $rule = $this->approvalWorkflow->resolveRule($tenant->id, 'SUPPLIER_BILL');
        $managerLimit = $rule !== null ? (float) $rule->manager_limit : ApprovalWorkflowService::DEFAULT_MANAGER_LIMIT;

        if ($path['path_code'] === 'PATH_1_STANDARD' && ! $isAccountant) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'error' => 'ACCOUNTANT_PAYER_REQUIRED',
                'message' => 'Standard AP payments must be executed by the Branch Accountant.',
            ];
        }

        if ($path['path_code'] === 'PATH_2_MANUAL_ACCOUNTANT') {
            if ($isAccountant && $path['accountants_in_branch'] >= 2) {
                return null;
            }

            if ($tenant->sod_profile === 'STRICT' || ! $isBm || $payAmount > $managerLimit) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_FORBIDDEN,
                    'block' => new StructuredBlockPayload(
                        ruleCode: RuleCode::SOD_NO_INDEPENDENT_CHECKER,
                        responseCategory: RuleCode::SOD_NO_INDEPENDENT_CHECKER->category(),
                        i18nKey: 'sod.error.no_checker',
                        userMessage: 'No second independent Accountant exists for this manual bill. Escalate payment to Tenant Admin via Approvals (Executive Emergency Settlement).',
                        nextStepActor: 'TENANT_ADMIN',
                    ),
                ];
            }
        }

        if ($path['path_code'] === 'PATH_3_NO_ACCOUNTANT' && $isBm && $payAmount > $managerLimit) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => new StructuredBlockPayload(
                    ruleCode: RuleCode::MANAGER_LIMIT_EXCEEDED,
                    responseCategory: RuleCode::MANAGER_LIMIT_EXCEEDED->category(),
                    i18nKey: 'sod.error.manager_limit',
                    userMessage: 'AP payment exceeds Branch Manager Limit. Escalate to Tenant Admin via Approvals (Executive Emergency Settlement).',
                    nextStepActor: 'TENANT_ADMIN',
                ),
            ];
        }

        if ($path['path_code'] === 'PATH_4_SOLO_BM') {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => new StructuredBlockPayload(
                    ruleCode: RuleCode::SOD_NO_INDEPENDENT_CHECKER,
                    responseCategory: RuleCode::SOD_NO_INDEPENDENT_CHECKER->category(),
                    i18nKey: 'sod.error.no_checker',
                    userMessage: 'Solo-BM bills require Tenant Admin Executive Emergency Settlement via Approvals.',
                    nextStepActor: 'TENANT_ADMIN',
                ),
            ];
        }

        return null;
    }
}

