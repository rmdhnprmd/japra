<?php

declare(strict_types=1);

namespace App\Actions\Hr;

use App\Contracts\Payment\PaymentGatewayInterface;
use App\Data\StructuredBlockPayload;
use App\DTO\Payment\CreateDisbursementDTO;
use App\DTO\Payment\DisbursementResultDTO;
use App\Enums\RuleCode;
use App\Enums\SecurityErrorCode;
use App\Exceptions\DomainBlockException;
use App\Models\Branch;
use App\Models\CashBankAccount;
use App\Models\EmployeeShortageClaim;
use App\Models\PayoutBatch;
use App\Models\PayoutBatchItem;
use App\Models\PayrollBatch;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\AccountingPeriodGuard;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\Hr\BankPayrollExportService;
use App\Services\Hr\HrAccessService;
use App\Services\Hr\PayoutIdempotencyKey;
use App\Services\Hr\PayrollPayoutReversalService;
use App\Services\Payment\Mock\FakePaymentService;
use App\Services\Payment\Xendit\XenditPaymentService;
use App\Services\Rbac\BranchRoleDirectoryService;
use App\Services\SecurityAuditLogger;
use App\Services\Sod\SodRuleEngine;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Step 4 Payroll Disbursement: enforces AUDITOR_SIGN_OFF_REQUIRED, Deputy/Self guards,
 * posts balanced GL entries, deducts Cash/Bank & Shortage Claims, dispatches live
 * Xendit Disbursements HTTP requests or stages Indonesian Bank Mass Transfer files,
 * and triggers GL reversal journals to PAYROLL_PAYABLE (2120) on failures.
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
        private readonly PaymentGatewayInterface $paymentGateway,
        private readonly BankPayrollExportService $bankExportService,
        private readonly PayrollPayoutReversalService $reversalService,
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
        $channel = strtoupper(trim((string) ($data['payment_channel'] ?? 'BANK_TRANSFER')));
        $bankExportFormat = isset($data['bank_export_format']) && trim((string) $data['bank_export_format']) !== ''
            ? strtoupper(trim((string) $data['bank_export_format']))
            : null;

        $gateway = $channel === 'XENPAYOUTS' ? $this->resolveProductionSafeXenditGateway() : null;

        try {
            if ($channel === 'BANK_FILE_EXPORT' && $bankExportFormat !== null && ! in_array($bankExportFormat, BankPayrollExportService::SUPPORTED_FORMATS, true)) {
                throw new \InvalidArgumentException('Unsupported bank_export_format specified.');
            }

            [$updatedBatch, $payoutBatch, $dispatchedDtos, $effectiveBranchId] = DB::transaction(function () use (
                $tenant,
                $actor,
                $batch,
                $branchId,
                $data,
                $postingDate,
                $channel,
                $bankExportFormat,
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
                $totalPph21EmployerBorne = round((float) $lockedBatch->items->sum('pph21_employer_borne'), 4);
                $totalBpjsEmp = round((float) $lockedBatch->total_bpjs_employee, 4);
                $totalBpjsEr = round((float) $lockedBatch->total_bpjs_employer, 4);
                $totalShortage = round((float) $lockedBatch->total_shortage_deduction, 4);
                $totalNet = round((float) $lockedBatch->total_net_amount, 4);

                if ($channel === 'BANK_FILE_EXPORT') {
                    $this->bankExportService->validateRecipientAccounts(
                        $lockedBatch->items->map(static fn ($item): array => [
                            'employee_id' => $item->employee_id,
                            'employee_code' => $item->employee?->employee_code ?: $item->employee_id,
                            'bank_code' => $item->employee?->bank_code,
                            'account_number' => $item->employee?->bank_account_number,
                            'account_holder_name' => $item->employee?->bank_account_holder ?: $item->employee?->full_name,
                            'amount' => (float) $item->net_take_home_pay,
                        ]),
                    );
                }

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
                if ($totalPph21EmployerBorne > 0.0) {
                    $journalLines[] = ['coa_code' => SystemCoaCatalog::SALARY_EXPENSE, 'debit' => $totalPph21EmployerBorne, 'memo' => 'PPh 21 borne by employer (NETT)'];
                }
                if ($totalBpjsEr > 0.0) {
                    $journalLines[] = ['coa_code' => SystemCoaCatalog::BPJS_EMPLOYER_EXPENSE, 'debit' => $totalBpjsEr, 'memo' => 'BPJS Employer contributions'];
                }
                if ($totalPph21 > 0.0) {
                    $journalLines[] = ['coa_code' => SystemCoaCatalog::PPH21_PAYABLE, 'credit' => $totalPph21, 'memo' => 'PPh 21 withheld'];
                } elseif ($totalPph21 < 0.0) {
                    $journalLines[] = ['coa_code' => SystemCoaCatalog::PPH21_PAYABLE, 'debit' => abs($totalPph21), 'memo' => 'PPh 21 year-end over-withholding refund'];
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
                    defaultCostCenterId: $lockedBatch->cost_center_id,
                    defaultDepartmentId: $lockedBatch->department_id,
                    defaultProjectId: $lockedBatch->project_id,
                );

                // 3. Create PayoutBatch & PayoutBatchItems (channel-aware)
                $payoutBatchId = Uuid::v7()->toRfc4122();
                $isImmediateManual = $channel === 'BANK_TRANSFER';
                $payoutBatch = PayoutBatch::create([
                    'id' => $payoutBatchId,
                    'tenant_id' => $tenant->id,
                    'branch_id' => $effectiveBranchId,
                    'payroll_batch_id' => $lockedBatch->id,
                    'cash_bank_account_id' => $account->id,
                    'channel' => $channel,
                    'bank_export_format' => $bankExportFormat,
                    'batch_reference' => 'POUT-'.Uuid::v7()->toRfc4122(),
                    'source_type' => 'PAYROLL',
                    'total_recipients' => $lockedBatch->items->count(),
                    'total_amount' => number_format($totalNet, 4, '.', ''),
                    'total_fee' => '0.0000',
                    'status' => $isImmediateManual ? 'COMPLETED' : 'PROCESSING',
                    'authorized_by_user_id' => $actor->id,
                    'secondary_oversight_token' => $lockedBatch->secondary_oversight_token,
                    'idempotency_key' => $idempotencyKey !== null && Uuid::isValid($idempotencyKey)
                        ? $idempotencyKey
                        : PayoutIdempotencyKey::forBatch($lockedBatch->id, $channel),
                    'is_sample_data' => false,
                ]);

                /** @var list<array{payout_item_id: string, dto: CreateDisbursementDTO}> $dispatchedDtos */
                $dispatchedDtos = [];

                foreach ($lockedBatch->items as $item) {
                    $emp = $item->employee;
                    $netAmt = round((float) $item->net_take_home_pay, 4);
                    $bankCode = strtoupper(trim((string) ($emp?->bank_code ?: 'BCA')));
                    $accNum = trim((string) ($emp?->bank_account_number ?: '0000000000'));
                    $accHolder = trim((string) ($emp?->bank_account_holder ?: $emp?->full_name ?: 'Employee'));
                    $itemIdemKey = PayoutIdempotencyKey::forItem($lockedBatch->id, $item->id, 0);
                    $payoutItemId = Uuid::v7()->toRfc4122();

                    $payoutItem = PayoutBatchItem::create([
                        'id' => $payoutItemId,
                        'payout_batch_id' => $payoutBatch->id,
                        'tenant_id' => $tenant->id,
                        'payroll_batch_item_id' => $item->id,
                        'recipient_reference_id' => $item->employee_id,
                        'channel' => $channel,
                        'bank_code' => $bankCode,
                        'account_number' => $accNum,
                        'account_holder_name' => $accHolder,
                        'amount' => number_format($netAmt, 4, '.', ''),
                        'xendit_disbursement_id' => null,
                        'external_reference' => $isImmediateManual ? $payoutBatch->batch_reference : $payoutItemId,
                        'status' => $isImmediateManual ? 'COMPLETED' : 'PENDING',
                        'transfer_status' => $isImmediateManual ? 'DISBURSED' : 'PENDING',
                        'provider_status' => $isImmediateManual ? 'MANUAL_BANK_CONFIRMED' : 'AWAITING_DISPATCH',
                        'provider_updated_at' => now(),
                        'failure_code' => null,
                        'failure_reason' => null,
                        'idempotency_key' => $itemIdemKey,
                        'retry_count' => 0,
                        'disbursed_at' => $isImmediateManual ? now() : null,
                        'is_sample_data' => false,
                    ]);

                    if ($channel === 'XENPAYOUTS' && $netAmt > 0.0) {
                        $emailList = [];
                        if ($emp?->contact_email && trim($emp->contact_email) !== '') {
                            $emailList[] = trim($emp->contact_email);
                        }
                        $dispatchedDtos[] = [
                            'payout_item_id' => $payoutItem->id,
                            'dto' => new CreateDisbursementDTO(
                                externalId: $payoutItem->id,
                                bankCode: $bankCode,
                                accountNumber: $accNum,
                                accountHolderName: $accHolder,
                                amount: $netAmt,
                                description: "Payroll {$lockedBatch->batch_number} ({$lockedBatch->period_year_month})",
                                idempotencyKey: $itemIdemKey,
                                emailTo: $emailList,
                            ),
                        ];
                    }
                }

                // 4. Deduct full net cash out upfront; failures reverse cleanly back to 2120
                $account->forceFill([
                    'balance' => number_format(round($currentBal - $totalNet, 4), 4, '.', ''),
                ])->save();

                $lockedBatch->forceFill([
                    'status' => 'DISBURSED',
                    'disbursed_by' => $actor->id,
                    'disbursed_at' => now(),
                    'cash_bank_account_id' => $account->id,
                    'disbursement_journal_entry_id' => $je->id,
                ])->save();

                if ($channel !== 'XENPAYOUTS') {
                    $this->auditLogger->logTenantEvent(
                        tenantId: $tenant->id,
                        branchId: $effectiveBranchId,
                        actorId: $actor->id,
                        eventType: 'PAYROLL_DISBURSED',
                        targetType: 'payroll_batch',
                        targetId: $lockedBatch->id,
                        auditMetadata: [
                            'batch_number' => $lockedBatch->batch_number,
                            'total_net_amount' => $totalNet,
                            'failed_count' => 0,
                            'failed_amount' => 0.0,
                            'channel' => $channel,
                            'bank_export_format' => $bankExportFormat,
                        ],
                        ipAddress: $ipAddress,
                    );
                }

                return [
                    $lockedBatch->fresh(['branch', 'creator', 'verifier', 'approver', 'disburser', 'items.employee', 'payoutBatch.items']),
                    $payoutBatch->fresh('items'),
                    $dispatchedDtos,
                    $effectiveBranchId,
                ];
            });

            if ($channel === 'XENPAYOUTS' && $gateway !== null) {
                $subAccountId = trim((string) ($tenant->xendit_sub_account_id ?? ''));
                $subAccountArg = $subAccountId !== '' ? $subAccountId : null;

                /** @var list<array{payout_item_id: string, result: DisbursementResultDTO}> $responses */
                $responses = [];
                foreach ($dispatchedDtos as $entry) {
                    $responses[] = [
                        'payout_item_id' => $entry['payout_item_id'],
                        'result' => $gateway->createDisbursement($entry['dto'], $subAccountArg),
                    ];
                }

                [$updatedBatch, $payoutBatch] = DB::transaction(function () use (
                    $tenant,
                    $actor,
                    $updatedBatch,
                    $payoutBatch,
                    $responses,
                    $postingDate,
                    $effectiveBranchId,
                    $ipAddress,
                ): array {
                    /** @var PayrollBatch $lockedBatch */
                    $lockedBatch = PayrollBatch::query()
                        ->where('tenant_id', $tenant->id)
                        ->lockForUpdate()
                        ->findOrFail($updatedBatch->id);

                    /** @var PayoutBatch $lockedPayout */
                    $lockedPayout = PayoutBatch::query()
                        ->where('tenant_id', $tenant->id)
                        ->lockForUpdate()
                        ->findOrFail($payoutBatch->id);

                    $now = now();
                    $failedIds = [];
                    foreach ($responses as $entry) {
                        /** @var PayoutBatchItem|null $pi */
                        $pi = PayoutBatchItem::query()
                            ->where('tenant_id', $tenant->id)
                            ->lockForUpdate()
                            ->find($entry['payout_item_id']);
                        if (! $pi instanceof PayoutBatchItem) {
                            continue;
                        }

                        $res = $entry['result'];
                        $itemStatus = match ($res->transferStatus) {
                            'DISBURSED' => 'COMPLETED',
                            'FAILED' => 'FAILED',
                            default => 'PROCESSING',
                        };
                        if ($res->transferStatus === 'FAILED') {
                            $failedIds[] = $pi->id;
                        }

                        $pi->forceFill([
                            'xendit_disbursement_id' => $res->providerId !== '' ? $res->providerId : $pi->xendit_disbursement_id,
                            'external_reference' => $res->providerId !== '' ? $res->providerId : $res->externalId,
                            'transfer_status' => $res->transferStatus,
                            'status' => $itemStatus,
                            'provider_status' => $res->providerStatus,
                            'provider_updated_at' => $now,
                            'failure_code' => $res->transferStatus === 'FAILED' ? $res->failureCode : null,
                            'failure_reason' => $res->transferStatus === 'FAILED' ? $res->failureReason : null,
                            'disbursed_at' => $res->transferStatus === 'DISBURSED' ? $now : $pi->disbursed_at,
                        ])->save();
                    }

                    if ($failedIds !== []) {
                        $this->reversalService->reverseUnreversedFailedItems(
                            tenantId: $tenant->id,
                            payoutBatch: $lockedPayout,
                            payrollBatch: $lockedBatch,
                            actorId: $actor->id,
                            postingDate: $postingDate,
                            onlyItemIds: $failedIds,
                        );
                    }

                    $summary = $this->reversalService->syncBatchStatuses($tenant->id, $lockedPayout, $lockedBatch);
                    $failedCount = $summary['failed'];
                    $failedTotal = (float) PayoutBatchItem::query()
                        ->where('tenant_id', $tenant->id)
                        ->where('payout_batch_id', $lockedPayout->id)
                        ->where('transfer_status', 'FAILED')
                        ->sum('amount');

                    $this->auditLogger->logTenantEvent(
                        tenantId: $tenant->id,
                        branchId: $effectiveBranchId,
                        actorId: $actor->id,
                        eventType: $failedCount > 0 ? 'PAYROLL_PARTIALLY_FAILED_DISBURSEMENT' : 'PAYROLL_DISBURSED',
                        targetType: 'payroll_batch',
                        targetId: $lockedBatch->id,
                        auditMetadata: [
                            'batch_number' => $lockedBatch->batch_number,
                            'total_net_amount' => (float) $lockedBatch->total_net_amount,
                            'disbursed_count' => $summary['disbursed'],
                            'pending_count' => $summary['pending'],
                            'failed_count' => $failedCount,
                            'failed_amount' => $failedTotal,
                            'channel' => 'XENPAYOUTS',
                        ],
                        ipAddress: $ipAddress,
                    );

                    return [
                        $lockedBatch->fresh(['branch', 'creator', 'verifier', 'approver', 'disburser', 'items.employee', 'payoutBatch.items']),
                        $lockedPayout->fresh('items'),
                    ];
                });
            }
        } catch (DomainBlockException $e) {
            return ['ok' => false, 'status' => $e->httpStatus, 'block' => $e->payload];
        } catch (\InvalidArgumentException $e) {
            $msg = $e->getMessage();
            $code = str_starts_with($msg, 'PAYROLL_BANK_ACCOUNT_INVALID:') ? 'PAYROLL_BANK_ACCOUNT_INVALID' : 'PAYROLL_DISBURSEMENT_ERROR';

            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => $code, 'message' => $msg];
        }

        return ['ok' => true, 'batch' => $updatedBatch, 'payout_batch' => $payoutBatch];
    }

    private function resolveProductionSafeXenditGateway(): PaymentGatewayInterface
    {
        $secret = trim((string) config('services.xendit.secret_key', ''));
        $callbackToken = trim((string) config('services.xendit.callback_token', ''));

        if (app()->environment('production') && ($secret === '' || $callbackToken === '')) {
            throw new \RuntimeException('Xendit disbursement credentials (XENDIT_SECRET_KEY and XENDIT_CALLBACK_TOKEN) are required in production.');
        }

        if ($secret !== '' && $this->paymentGateway instanceof FakePaymentService) {
            return new XenditPaymentService(
                secretKey: $secret,
                baseUrl: (string) config('services.xendit.base_url', 'https://api.xendit.co'),
            );
        }

        if (app()->environment('production') && $this->paymentGateway instanceof FakePaymentService) {
            throw new \RuntimeException('FakePaymentService is forbidden in production for payroll disbursements.');
        }

        return $this->paymentGateway;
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
