<?php

declare(strict_types=1);

namespace App\Actions\Finance;

use App\Data\StructuredBlockPayload;
use App\Enums\RuleCode;
use App\Exceptions\DomainBlockException;
use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\SupplierBill;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\ApSodRoutingService;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\SecurityAuditLogger;
use App\Services\Sod\SodRuleEngine;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Executes 3-Way Match AP Verification (PO vs GRN vs Supplier Bill), posts GL (2105/6102 + 1150 -> 2101),
 * and routes SUPPLIER_BILL into Approval Inbox across 4 SoD paths (PRD 05 §6.7.2 & PRD 18 §5.2).
 */
final class VerifyThreeWayMatchAction
{
    public function __construct(
        private readonly ApSodRoutingService $apRouting,
        private readonly LedgerPostingService $ledger,
        private readonly ApprovalWorkflowService $approvalWorkflow,
        private readonly SodRuleEngine $sodEngine,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @return array{ok: true, bill: SupplierBill, approval_item_id: string, sod_path: string}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string, match?: array<string, mixed>}
     */
    public function execute(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        SupplierBill $bill,
        ?string $ipAddress = null,
    ): array {
        if ($bill->branch_id !== $branch->id) {
            return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $this->sodEngine->branchContextMismatch($branch->id, $bill->branch_id)];
        }

        if ($bill->status !== 'PENDING_VERIFICATION') {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'BILL_NOT_PENDING_VERIFICATION',
                'message' => "Supplier Bill {$bill->bill_number} must be PENDING_VERIFICATION (current: {$bill->status}).",
            ];
        }

        if ($bill->created_by === $actor->id) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => $this->sodEngine->selfApprovalGuard($bill->created_by, $actor->id),
            ];
        }

        $path = $this->apRouting->resolvePath($tenant->id, $bill);
        $actor->loadMissing('roles');
        $isBm = ! $actor->isTenantAdmin() && $actor->hasRole('BRANCH_MANAGER') && ! $actor->hasRole('ACCOUNTANT');

        // Path 1 standard expects Accountant verifier when active Accountant exists (unless no Accountant -> Path 3)
        if ($path['path_code'] === 'PATH_1_STANDARD' && $isBm && $tenant->sod_profile === 'STRICT') {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'error' => 'ACCOUNTANT_VERIFIER_REQUIRED',
                'message' => 'In Standard Path 1 (Strict), 3-Way Match verification must be performed by an independent Branch Accountant.',
            ];
        }

        // Path 2 (Manual Accountant bill): must be verified by Branch Manager (or TA if escalated), not another Accountant in single-accountant branch
        if ($path['path_code'] === 'PATH_2_MANUAL_ACCOUNTANT' && ! $isBm && ! $actor->isTenantAdmin() && $path['accountants_in_branch'] < 2) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => new StructuredBlockPayload(
                    ruleCode: RuleCode::SOD_NO_INDEPENDENT_CHECKER,
                    responseCategory: RuleCode::SOD_NO_INDEPENDENT_CHECKER->category(),
                    i18nKey: 'sod.error.no_checker',
                    userMessage: 'Manual Accountant bill verification must be performed by the Branch Manager or escalated to Tenant Admin.',
                    nextStepActor: 'BRANCH_MANAGER',
                ),
            ];
        }

        $match = $this->apRouting->evaluateThreeWayMatch($bill);
        if (! $match['matched']) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'THREE_WAY_MATCH_MISMATCH',
                'message' => (string) ($match['mismatch_reason'] ?? '3-Way Match discrepancy detected.'),
                'match' => $match,
            ];
        }

        try {
            $result = DB::transaction(function () use ($tenant, $branch, $actor, $bill, $path, $match, $ipAddress): array {
                $lockedBill = SupplierBill::query()
                    ->where('tenant_id', $tenant->id)
                    ->lockForUpdate()
                    ->find($bill->id);

                if (! $lockedBill instanceof SupplierBill || $lockedBill->branch_id !== $branch->id) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_NOT_FOUND,
                        'error' => 'BILL_NOT_FOUND',
                        'message' => 'Supplier Bill not found in branch context.',
                    ];
                }

                if ($lockedBill->status !== 'PENDING_VERIFICATION') {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                        'error' => 'BILL_NOT_PENDING_VERIFICATION',
                        'message' => "Supplier Bill {$lockedBill->bill_number} must be PENDING_VERIFICATION (current: {$lockedBill->status}).",
                    ];
                }

                $this->postAccrualJournal($tenant->id, $branch->id, $actor->id, $lockedBill, $match);

                $lockedBill->forceFill([
                    'status' => 'VERIFIED',
                    'verified_by' => $actor->id,
                    'verified_at' => now(),
                ])->save();

                $approvalRes = $this->approvalWorkflow->submit($tenant, $actor, $branch, [
                    'subject_type' => 'SUPPLIER_BILL',
                    'subject_id' => $lockedBill->id,
                    'subject_reference' => $lockedBill->bill_number,
                    'subject_summary' => sprintf(
                        'AP Bill %s (%s) — %s',
                        $lockedBill->bill_number,
                        $path['path_code'],
                        $lockedBill->supplier?->name ?? 'Supplier',
                    ),
                    'amount' => (float) $lockedBill->total_amount,
                ], $ipAddress);

                if (! $approvalRes['ok']) {
                    throw new DomainBlockException($approvalRes['block'], $approvalRes['status']);
                }

                /** @var ApprovalItem $item */
                $item = $approvalRes['item'];

                // PRD 10 rows 37, 38, 40: STRICT Path 2 & Path 3 must escalate to Tier 2 TA so BM doesn't verify AND approve
                $forceTa = $tenant->sod_profile === 'STRICT'
                    && in_array($path['path_code'], ['PATH_2_MANUAL_ACCOUNTANT', 'PATH_3_NO_ACCOUNTANT', 'PATH_4_SOLO_BM'], true);

                if ($forceTa && (int) $item->tier_level !== 2) {
                    $item->forceFill([
                        'tier_level' => 2,
                        'status' => 'ESCALATED',
                        'rule_code' => RuleCode::SOD_NO_INDEPENDENT_CHECKER->value,
                    ])->save();
                }

                $item->forceFill([
                    'action_payload' => ['sod_path' => $path['path_code']],
                ])->save();

                $this->auditLogger->logTenantEvent(
                    tenantId: $tenant->id,
                    branchId: $branch->id,
                    actorId: $actor->id,
                    eventType: 'AP_THREE_WAY_VERIFIED',
                    targetType: 'supplier_bill',
                    targetId: $lockedBill->id,
                    auditMetadata: [
                        'bill_number' => $lockedBill->bill_number,
                        'sod_path' => $path['path_code'],
                        'approval_item_id' => $item->id,
                    ],
                    ipAddress: $ipAddress,
                );

                return [
                    'ok' => true,
                    'bill' => $lockedBill->fresh(['branch', 'supplier', 'purchaseOrder', 'creator', 'verifier', 'approver', 'lines']),
                    'approval_item_id' => $item->id,
                    'sod_path' => $path['path_code'],
                ];
            });
        } catch (DomainBlockException $e) {
            return ['ok' => false, 'status' => $e->httpStatus, 'block' => $e->payload];
        }

        return $result;
    }

    /**
     * Used by Path 4 Solo-BM (or TA in Approval Inbox) when no branch verifier exists.
     *
     * @return array{ok: true, approval_item: ApprovalItem}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function escalateVerifyToApproval(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        SupplierBill $bill,
        ?string $ipAddress = null,
    ): array {
        if ($bill->branch_id !== $branch->id) {
            return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $this->sodEngine->branchContextMismatch($branch->id, $bill->branch_id)];
        }

        return DB::transaction(function () use ($tenant, $branch, $actor, $bill, $ipAddress): array {
            $lockedBill = SupplierBill::query()
                ->where('tenant_id', $tenant->id)
                ->lockForUpdate()
                ->find($bill->id);

            if (! $lockedBill instanceof SupplierBill || $lockedBill->branch_id !== $branch->id) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_NOT_FOUND,
                    'error' => 'BILL_NOT_FOUND',
                    'message' => 'Supplier Bill not found in branch context.',
                ];
            }

            if ($lockedBill->status !== 'PENDING_VERIFICATION') {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'BILL_NOT_PENDING_VERIFICATION',
                    'message' => "Supplier Bill {$lockedBill->bill_number} must be PENDING_VERIFICATION before escalating verification (current: {$lockedBill->status}).",
                ];
            }

            $hasActiveEscalation = ApprovalItem::query()
                ->where('tenant_id', $tenant->id)
                ->where('subject_type', 'SUPPLIER_BILL_VERIFY')
                ->where('subject_id', $lockedBill->id)
                ->whereIn('status', ['PENDING', 'ESCALATED', 'REQUEST_CHANGES'])
                ->exists();

            if ($hasActiveEscalation) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_CONFLICT,
                    'error' => 'VERIFICATION_ESCALATION_ALREADY_PENDING',
                    'message' => "Supplier Bill {$lockedBill->bill_number} already has an active verification escalation awaiting review.",
                ];
            }

            $res = $this->approvalWorkflow->submit($tenant, $actor, $branch, [
                'subject_type' => 'SUPPLIER_BILL_VERIFY',
                'subject_id' => $lockedBill->id,
                'subject_reference' => $lockedBill->bill_number,
                'subject_summary' => "Escalate 3-Way Match & Approval for {$lockedBill->bill_number} (No Independent Verifier)",
                'amount' => (float) $lockedBill->total_amount,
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
            ])->save();

            return ['ok' => true, 'approval_item' => $item->fresh(['branch', 'maker', 'decider'])];
        });
    }

    /**
     * @param  array{is_po_linked: bool, bill_subtotal: float, bill_tax: float}  $match
     */
    public function postAccrualJournal(string $tenantId, string $branchId, string $actorId, SupplierBill $bill, array $match): void
    {
        $total = round((float) $bill->total_amount, 4);
        if ($total < 0.0001) {
            return;
        }

        $subtotal = round((float) $match['bill_subtotal'], 4);
        $tax = round((float) $match['bill_tax'], 4);
        $debitCode = $match['is_po_linked'] ? SystemCoaCatalog::GRN_CLEARING : SystemCoaCatalog::OPERATING_EXPENSE;

        $lines = [];
        if ($subtotal >= 0.0001) {
            $lines[] = ['coa_code' => $debitCode, 'debit' => $subtotal, 'memo' => "AP 3-Way Match {$bill->bill_number}"];
        }
        if ($tax >= 0.0001) {
            $lines[] = ['coa_code' => SystemCoaCatalog::VAT_INPUT, 'debit' => $tax, 'memo' => "VAT input {$bill->bill_number}"];
        }
        if ($lines === []) {
            $lines[] = ['coa_code' => $debitCode, 'debit' => $total, 'memo' => "AP {$bill->bill_number}"];
        }
        $lines[] = ['coa_code' => SystemCoaCatalog::AP, 'credit' => $total, 'memo' => "Supplier payable {$bill->bill_number}"];

        $this->ledger->post(
            tenantId: $tenantId,
            branchId: $branchId,
            actorId: $actorId,
            sourceType: 'AP_BILL_VERIFY',
            sourceId: $bill->id,
            description: "3-Way Match AP Recognition {$bill->bill_number}",
            lines: $lines,
        );
    }
}

