<?php

declare(strict_types=1);

namespace App\Actions\Hr;

use App\Data\StructuredBlockPayload;
use App\Enums\RuleCode;
use App\Enums\SecurityErrorCode;
use App\Exceptions\DomainBlockException;
use App\Models\Branch;
use App\Models\CashBankAccount;
use App\Models\EmployeeShortageClaim;
use App\Models\PayrollBatch;
use App\Models\PayoutBatch;
use App\Models\PayoutBatchItem;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\AccountingPeriodGuard;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\Hr\HrAccessService;
use App\Services\Rbac\BranchRoleDirectoryService;
use App\Services\SecurityAuditLogger;
use App\Services\Sod\SodRuleEngine;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Step 4 Payroll Disbursement: enforces AUDITOR_SIGN_OFF_REQUIRED, Deputy/Self guards,
 * posts balanced GL entries, deducts Cash/Bank & Shortage Claims, and supports
 * XenPayouts partial-failure reversal journals (PRD 05 §6.7.3-5, Tech 09 §4).
 */
final class DisbursePayrollBatchAction
{
    public function __construct(
        private readonly HrAccessService $hrAccess,
        private readonly ApprovalWorkflowService $approvalWorkflow,
        private readonly BranchRoleDirectoryService $roleDirectory,
        private readonly LedgerPostingService $ledger,
        private readonly AccountingPeriodGuard $periodGuard,
        private readonly SodRuleEngine $sodEngine,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, batch: PayrollBatch, payout_batch: PayoutBatch}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function execute(
        Tenant $tenant,
        User $actor,
        PayrollBatch $batch,
        array $data,
        ?string $idempotencyKey = null,
        ?string $ipAddress = null,
    ): array {
        $actor->loadMissing('roles');

        if ($guardError = $this->enforceAuthorityAndOversight($tenant, $actor, $batch)) {
            return $guardError;
        }

        $branchId = $batch->branch_id;
        $postingDate = ! empty($data['posting_date']) ? Carbon::parse((string) $data['posting_date']) : now();
        $failedEmpIds = array_map('strval', (array) ($data['failed_employee_ids'] ?? []));

        try {
            [$updatedBatch, $payoutBatch] = DB::transaction(function () use (
                $tenant,
                $actor,
                $batch,
                $branchId,
                $data,
                $postingDate,
                $failedEmpIds,
                $idempotencyKey,
                $ipAddress,
            ): array {
                /** @var PayrollBatch $lockedBatch */
                $lockedBatch = PayrollBatch::query()
                    ->where('tenant_id', $tenant->id)
                    ->with('items.employee')
                    ->lockForUpdate()
                    ->findOrFail($batch->id);

                if ($lockedBatch->status !== 'APPROVED_FOR_DISBURSEMENT') {
                    throw new \InvalidArgumentException("Payroll batch must be APPROVED_FOR_DISBURSEMENT (current: {$lockedBatch->status}).");
                }

                $accountQuery = CashBankAccount::query()
                    ->where('tenant_id', $tenant->id)
                    ->lockForUpdate();
                if ($branchId !== null && $lockedBatch->batch_scope === 'REGULAR_STAFF') {
                    $accountQuery->where('branch_id', $branchId);
                }
                $account = $accountQuery->find($data['cash_bank_account_id']);

                if (! $account instanceof CashBankAccount) {
                    throw new \InvalidArgumentException('Cash/Bank account not found in target scope.');
                }

                $effectiveBranchId = $branchId ?: $account->branch_id;
                $periodCheck = $this->periodGuard->assertPostingAllowed($tenant->id, $effectiveBranchId, $postingDate);
                if (! $periodCheck['ok']) {
                    throw new DomainBlockException($periodCheck['block'], $periodCheck['status']);
                }

                $totalGross = round((float) $lockedBatch->total_gross_amount, 4);
                $totalPph21 = round((float) $lockedBatch->total_pph21_amount, 4);
                $totalBpjsEmp = round((float) $lockedBatch->total_bpjs_employee, 4);
                $totalBpjsEr = round((float) $lockedBatch->total_bpjs_employer, 4);
                $totalShortage = round((float) $lockedBatch->total_shortage_deduction, 4);
                $totalNet = round((float) $lockedBatch->total_net_amount, 4);

                $currentBal = round((float) $account->balance, 4);
                if ($currentBal + 0.0001 < $totalNet) {
                    throw new \InvalidArgumentException(sprintf(
                        'Insufficient balance in %s (available: Rp %s, required: Rp %s).',
                        $account->name,
                        number_format($currentBal, 0, ',', '.'),
                        number_format($totalNet, 0, ',', '.'),
                    ));
                }

                // 1. Settle employee_shortage_claims atomically (FIFO per employee)
                $this->applyShortageClaimDeductions($tenant->id, $lockedBatch, $actor->id);

                // 2. Post primary balanced Payroll GL Journal
                $journalLines = [
                    ['coa_code' => SystemCoaCatalog::SALARY_EXPENSE, 'debit' => $totalGross, 'memo' => "Payroll gross ({$lockedBatch->batch_number})"],
                ];
                if ($totalBpjsEr > 0.0) {
                    $journalLines[] = ['coa_code' => SystemCoaCatalog::BPJS_EMPLOYER_EXPENSE, 'debit' => $totalBpjsEr, 'memo' => 'BPJS Employer contributions'];
                }
                if ($totalPph21 > 0.0) {
                    $journalLines[] = ['coa_code' => SystemCoaCatalog::PPH21_PAYABLE, 'credit' => $totalPph21, 'memo' => 'PPh 21 withheld'];
                }
                $totalBpjsAll = round($totalBpjsEmp + $totalBpjsEr, 4);
                if ($totalBpjsAll > 0.0) {
                    $journalLines[] = ['coa_code' => SystemCoaCatalog::BPJS_PAYABLE, 'credit' => $totalBpjsAll, 'memo' => 'BPJS Employee + Employer payable'];
                }
                if ($totalShortage > 0.0) {
                    $journalLines[] = ['coa_code' => SystemCoaCatalog::EMPLOYEE_RECEIVABLE, 'credit' => $totalShortage, 'memo' => 'Cashier shortage claim deduction (PP 36/2021)'];
                }
                if ($totalNet > 0.0) {
                    $journalLines[] = ['coa_id' => $account->coa_id, 'credit' => $totalNet, 'memo' => "Net payroll disbursement from {$account->name}"];
                }

                $je = $this->ledger->post(
                    tenantId: $tenant->id,
                    branchId: $effectiveBranchId,
                    actorId: $actor->id,
                    sourceType: 'PAYROLL',
                    sourceId: $lockedBatch->id,
                    description: "Payroll Disbursement {$lockedBatch->batch_number} ({$lockedBatch->period_year_month})",
                    lines: $journalLines,
                    postingDate: $postingDate,
                );

                // 3. Create PayoutBatch & PayoutBatchItems (detecting failed bank rejections)
                $payoutBatchId = Uuid::v7()->toRfc4122();
                $payoutBatch = PayoutBatch::create([
                    'id' => $payoutBatchId,
                    'tenant_id' => $tenant->id,
                    'branch_id' => $effectiveBranchId,
                    'payroll_batch_id' => $lockedBatch->id,
                    'cash_bank_account_id' => $account->id,
                    'batch_reference' => 'POUT-'.Uuid::v7()->toRfc4122(),
                    'source_type' => 'PAYROLL',
                    'total_recipients' => $lockedBatch->items->count(),
                    'total_amount' => number_format($totalNet, 4, '.', ''),
                    'total_fee' => '0.0000',
                    'status' => 'PROCESSING',
                    'authorized_by_user_id' => $actor->id,
                    'secondary_oversight_token' => $lockedBatch->secondary_oversight_token,
                    'idempotency_key' => $idempotencyKey !== null && Uuid::isValid($idempotencyKey) ? $idempotencyKey : null,
                    'is_sample_data' => false,
                ]);

                $failedTotal = 0.0;
                $failedCount = 0;
                $channel = strtoupper((string) ($data['payment_channel'] ?? 'BANK_TRANSFER'));

                foreach ($lockedBatch->items as $item) {
                    $emp = $item->employee;
                    $netAmt = round((float) $item->net_take_home_pay, 4);
                    $bankCode = strtoupper(trim((string) ($emp?->bank_code ?: 'BCA')));
                    $accNum = trim((string) ($emp?->bank_account_number ?: '0000000000'));
                    $isFailed = $channel === 'XENPAYOUTS'
                        && (in_array($item->employee_id, $failedEmpIds, true) || in_array($bankCode, ['FAILED', 'INVALID'], true));

                    if ($isFailed) {
                        $failedTotal = round($failedTotal + $netAmt, 4);
                        $failedCount++;
                    }

                    PayoutBatchItem::create([
                        'id' => Uuid::v7()->toRfc4122(),
                        'payout_batch_id' => $payoutBatch->id,
                        'tenant_id' => $tenant->id,
                        'payroll_batch_item_id' => $item->id,
                        'recipient_reference_id' => $item->employee_id,
                        'bank_code' => $bankCode,
                        'account_number' => $accNum,
                        'account_holder_name' => (string) ($emp?->bank_account_holder ?: $emp?->full_name ?: 'Employee'),
                        'amount' => number_format($netAmt, 4, '.', ''),
                        'xendit_disbursement_id' => $isFailed ? null : 'xdisb-'.substr(Uuid::v7()->toRfc4122(), 0, 12),
                        'status' => $isFailed ? 'FAILED' : 'COMPLETED',
                        'failure_code' => $isFailed ? 'RECIPIENT_ACCOUNT_INVALID' : null,
                        'idempotency_key' => Uuid::v7()->toRfc4122(),
                        'retry_count' => 0,
                        'disbursed_at' => $isFailed ? null : now(),
                        'is_sample_data' => false,
                    ]);
                }

                // 4. Handle partial XenPayouts failure reversal journal or mark DISBURSED
                $reversalJeId = null;
                if ($failedCount > 0 && $failedTotal > 0.0) {
                    $netCashOut = round($totalNet - $failedTotal, 4);
                    $account->forceFill([
                        'balance' => number_format(round($currentBal - $netCashOut, 4), 4, '.', ''),
                    ])->save();

                    $reversalJe = $this->ledger->post(
                        tenantId: $tenant->id,
                        branchId: $effectiveBranchId,
                        actorId: $actor->id,
                        sourceType: 'PAYROLL_REVERSAL',
                        sourceId: $lockedBatch->id,
                        description: "Partial Payout Failure Reversal to Pending Payroll Payable ({$lockedBatch->batch_number})",
                        lines: [
                            ['coa_id' => $account->coa_id, 'debit' => $failedTotal, 'memo' => "Failed bank transfer returned to {$account->name}"],
                            ['coa_code' => SystemCoaCatalog::PAYROLL_PAYABLE, 'credit' => $failedTotal, 'memo' => 'Hutang Gaji Tertunda awaiting payout retry'],
                        ],
                        postingDate: $postingDate,
                        reversalOfJournalId: $je->id,
                    );
                    $reversalJeId = $reversalJe->id;

                    $payoutBatch->forceFill(['status' => 'PARTIALLY_FAILED'])->save();
                    $lockedBatch->forceFill(['status' => 'PARTIALLY_FAILED_DISBURSEMENT'])->save();
                } else {
                    $account->forceFill([
                        'balance' => number_format(round($currentBal - $totalNet, 4), 4, '.', ''),
                    ])->save();

                    $payoutBatch->forceFill(['status' => 'COMPLETED'])->save();
                    $lockedBatch->forceFill(['status' => 'DISBURSED'])->save();
                }

                $lockedBatch->forceFill([
                    'disbursed_by' => $actor->id,
                    'disbursed_at' => now(),
                    'cash_bank_account_id' => $account->id,
                    'disbursement_journal_entry_id' => $je->id,
                    'reversal_journal_entry_id' => $reversalJeId,
                ])->save();

                $this->auditLogger->logTenantEvent(
                    tenantId: $tenant->id,
                    branchId: $effectiveBranchId,
                    actorId: $actor->id,
                    eventType: $failedCount > 0 ? 'PAYROLL_PARTIALLY_FAILED_DISBURSEMENT' : 'PAYROLL_DISBURSED',
                    targetType: 'payroll_batch',
                    targetId: $lockedBatch->id,
                    auditMetadata: [
                        'batch_number' => $lockedBatch->batch_number,
                        'total_net_amount' => $totalNet,
                        'failed_count' => $failedCount,
                        'failed_amount' => $failedTotal,
                        'channel' => $channel,
                    ],
                    ipAddress: $ipAddress,
                );

                return [
                    $lockedBatch->fresh(['branch', 'creator', 'verifier', 'approver', 'disburser', 'items.employee', 'payoutBatch.items']),
                    $payoutBatch->fresh('items'),
                ];
            });
        } catch (DomainBlockException $e) {
            return ['ok' => false, 'status' => $e->httpStatus, 'block' => $e->payload];
        } catch (\InvalidArgumentException $e) {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'PAYROLL_DISBURSEMENT_ERROR', 'message' => $e->getMessage()];
        }

        return ['ok' => true, 'batch' => $updatedBatch, 'payout_batch' => $payoutBatch];
    }

    /**
     * @return array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}|null
     */
    public function enforceAuthorityAndOversight(Tenant $tenant, User $actor, PayrollBatch $batch): ?array
    {
        $isTa = $actor->isTenantAdmin();
        $deputy = ! $isTa ? $this->approvalWorkflow->activeDeputyFor($actor) : null;

        // Branch isolation for non-TA
        if (! $isTa && $batch->branch_id !== null && $actor->branch_id !== $batch->branch_id && $deputy === null) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => $this->sodEngine->branchContextMismatch((string) $actor->branch_id, $batch->branch_id),
            ];
        }

        // Executive & Owner payroll can ONLY be disbursed by Tenant Admin / Co-Admin
        if ($batch->batch_scope !== 'REGULAR_STAFF' && ! $isTa) {
            $ruleCode = $deputy !== null ? RuleCode::DEPUTY_CONFLICT_OF_INTEREST : null;

            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => $ruleCode !== null
                    ? new StructuredBlockPayload(
                        ruleCode: $ruleCode,
                        responseCategory: $ruleCode->category(),
                        i18nKey: 'sod.error.deputy_payroll_restricted',
                        userMessage: 'Deputy Approvers are strictly prohibited from disbursing Executive or Owner payroll batches.',
                        nextStepActor: 'TENANT_ADMIN',
                    )
                    : $this->hrAccess->payrollSelfActionBlocked(
                        'Only Tenant Admin / Co-Admin can disburse Executive or Owner payroll batches.',
                        ['batch_id' => $batch->id, 'scope' => $batch->batch_scope],
                    ),
            ];
        }

        // Deputy bank settlement opt-in check for REGULAR_STAFF
        if ($deputy !== null && ! $deputy->grant_bank_settlement) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => new StructuredBlockPayload(
                    ruleCode: RuleCode::DEPUTY_CONFLICT_OF_INTEREST,
                    responseCategory: RuleCode::DEPUTY_CONFLICT_OF_INTEREST->category(),
                    i18nKey: 'sod.error.deputy_bank_settlement_locked',
                    userMessage: 'Payroll disbursement authority is locked for Deputy Approvers unless explicitly granted.',
                    nextStepActor: 'TENANT_ADMIN',
                ),
            ];
        }

        // Accountant / TA / BM role permission check for REGULAR_STAFF
        if ($batch->batch_scope === 'REGULAR_STAFF' && ! $isTa && $deputy === null) {
            if (! $actor->hasRole('ACCOUNTANT')) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_FORBIDDEN,
                    'error' => 'ACCOUNTANT_DISBURSEMENT_REQUIRED',
                    'message' => 'Regular staff payroll disbursement must be executed by the Branch Accountant or Tenant Admin.',
                ];
            }
        }

        // Auditor sign-off enforcement MUST trigger before self-action checks (PRD 05 §6.7.3 item 4 & Tech 09 §4)
        if (
            $batch->requires_auditor_oversight
            && ($batch->status !== 'APPROVED_FOR_DISBURSEMENT' || empty($batch->secondary_oversight_token))
            && $batch->status !== 'PARTIALLY_FAILED_DISBURSEMENT'
        ) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => new StructuredBlockPayload(
                    ruleCode: SecurityErrorCode::AUDITOR_SIGN_OFF_REQUIRED,
                    responseCategory: 'BLOCK',
                    i18nKey: 'security.error.auditor_sign_off_required',
                    userMessage: 'Owner Payroll disbursement is blocked until the 256-bit Secondary Oversight / Auditor challenge is signed.',
                    nextStepActor: 'NONE',
                    overridePolicy: [
                        'mode' => 'AUDITOR_SIGN_OFF_REQUIRED',
                        'can_override' => false,
                        'requires_pin_and_reason' => false,
                        'notifies_auditor_email' => false,
                    ],
                    auditMetadata: ['batch_id' => $batch->id, 'status' => $batch->status],
                ),
            ];
        }

        $multiAdmin = $this->roleDirectory->countActiveTenantAdmins($tenant->id) >= 2;
        $hasValidAuditorSignOff = $batch->batch_scope === 'OWNER_PAYROLL'
            && ! $multiAdmin
            && $batch->requires_auditor_oversight
            && ! empty($batch->secondary_oversight_token);
        $isSoloExecAdmin = $batch->batch_scope === 'EXECUTIVE_OFFICER' && ! $multiAdmin && $isTa;

        // Self-action check: cannot disburse batch containing own salary unless Solo-Admin LIGHT or Auditor-signed Strict
        $actorInBatch = $batch->items()
            ->whereHas('employee', static fn ($q) => $q->where('user_id', $actor->id))
            ->exists();
        if ($actorInBatch) {
            if ($batch->batch_scope !== 'OWNER_PAYROLL' || $multiAdmin || ($tenant->sod_profile === 'STRICT' && ! $hasValidAuditorSignOff)) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_FORBIDDEN,
                    'block' => $this->hrAccess->payrollSelfActionBlocked(
                        'You cannot disburse a payroll batch containing your own salary.',
                        ['batch_id' => $batch->id, 'actor_id' => $actor->id],
                    ),
                ];
            }
        }

        if ($batch->created_by === $actor->id && ! ($isTa && ($tenant->sod_profile === 'LIGHT' || $hasValidAuditorSignOff || $isSoloExecAdmin))) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => $this->sodEngine->selfApprovalGuard($batch->created_by, $actor->id),
            ];
        }

        return null;
    }

    private function applyShortageClaimDeductions(string $tenantId, PayrollBatch $batch, string $actorId): void
    {
        foreach ($batch->items as $item) {
            $toDeduct = round((float) $item->shortage_claim_deduction, 4);
            $userId = $item->employee?->user_id;
            if ($toDeduct <= 0.0 || $userId === null) {
                continue;
            }

            $claims = EmployeeShortageClaim::query()
                ->where('tenant_id', $tenantId)
                ->where('employee_user_id', $userId)
                ->whereIn('status', ['OPEN', 'PARTIALLY_SETTLED'])
                ->where('remaining_balance', '>', 0)
                ->orderBy('created_at')
                ->lockForUpdate()
                ->get();

            $remainingToApply = $toDeduct;
            foreach ($claims as $claim) {
                if ($remainingToApply <= 0.0) {
                    break;
                }

                $claimRem = round((float) $claim->remaining_balance, 4);
                $slice = min($claimRem, $remainingToApply);
                $newRem = max(0.0, round($claimRem - $slice, 4));
                $newDed = round((float) $claim->deducted_amount + $slice, 4);

                $claim->forceFill([
                    'deducted_amount' => number_format($newDed, 4, '.', ''),
                    'remaining_balance' => number_format($newRem, 4, '.', ''),
                    'status' => $newRem < 0.0001 ? 'FULLY_SETTLED' : 'PARTIALLY_SETTLED',
                    'last_payroll_batch_id' => $batch->id,
                    'settlement_method' => 'PAYROLL_DEDUCTION',
                    'resolved_by' => $actorId,
                    'resolved_at' => now(),
                    'resolution_notes' => "Deducted in payroll batch {$batch->batch_number} (PP 36/2021 <= 50% cap)",
                ])->save();

                $remainingToApply = round($remainingToApply - $slice, 4);
            }
        }
    }
}
