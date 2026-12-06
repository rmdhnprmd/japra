<?php

declare(strict_types=1);

namespace App\Actions\Finance;

use App\Data\StructuredBlockPayload;
use App\Enums\RuleCode;
use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\SupplierBill;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\Sod\SodRuleEngine;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Escalates 3-Way Match verification to Tier 2 Tenant Admin Approval Inbox when no independent branch verifier exists.
 */
final class ApVerifyEscalationAction
{
    public function __construct(
        private readonly ApprovalWorkflowService $approvalWorkflow,
        private readonly SodRuleEngine $sodEngine,
    ) {}

    /**
     * @return array{ok: true, approval_item: ApprovalItem}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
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
}
