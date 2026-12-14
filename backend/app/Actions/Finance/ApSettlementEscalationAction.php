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
 * Submits Accounts Payable settlement requests to Tenant Admin Approval Inbox (Executive Emergency Settlement).
 */
final class ApSettlementEscalationAction
{
    public function __construct(
        private readonly ApprovalWorkflowService $approvalWorkflow,
        private readonly SodRuleEngine $sodEngine,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, approval_item: ApprovalItem}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function execute(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        SupplierBill $bill,
        array $data,
        ?string $ipAddress = null,
    ): array {
        return DB::transaction(function () use ($tenant, $branch, $actor, $bill, $data, $ipAddress): array {
            $lockedBill = SupplierBill::query()
                ->where('tenant_id', $tenant->id)
                ->lockForUpdate()
                ->find($bill->id);

            if (! $lockedBill instanceof SupplierBill) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_NOT_FOUND,
                    'error' => 'BILL_NOT_FOUND',
                    'message' => 'Supplier Bill not found.',
                ];
            }

            if ($lockedBill->branch_id !== $branch->id) {
                return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $this->sodEngine->branchContextMismatch($branch->id, $lockedBill->branch_id)];
            }

            if (! in_array($lockedBill->status, ['APPROVED', 'PARTIALLY_PAID'], true)) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'BILL_NOT_PAYABLE',
                    'message' => 'Only APPROVED or PARTIALLY_PAID bills can request TA Executive Emergency Settlement.',
                ];
            }

            if ($this->hasActiveSettlement($tenant->id, $lockedBill)) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_CONFLICT,
                    'error' => 'SETTLEMENT_ALREADY_PENDING',
                    'message' => "Supplier Bill {$lockedBill->bill_number} already has an active TA Emergency Settlement request awaiting review.",
                ];
            }

            $openAmount = max(0.0, round((float) $lockedBill->total_amount - (float) $lockedBill->paid_amount - (float) $lockedBill->debited_amount, 4));
            $payAmount = isset($data['amount']) ? round((float) $data['amount'], 4) : $openAmount;
            if ($payAmount <= 0.0 || $payAmount > ($openAmount + 0.0001)) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'INVALID_AP_PAYMENT_AMOUNT',
                    'message' => sprintf('Settlement amount (Rp %s) must be > 0 and <= open AP (Rp %s).', number_format($payAmount, 0, ',', '.'), number_format($openAmount, 0, ',', '.')),
                ];
            }

            $res = $this->approvalWorkflow->submit($tenant, $actor, $branch, [
                'subject_type' => 'AP_SETTLEMENT',
                'subject_id' => $lockedBill->id,
                'subject_reference' => $lockedBill->bill_number,
                'subject_summary' => "Executive Emergency Settlement for {$lockedBill->bill_number}",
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

            $lockedBill->forceFill(['settlement_approval_item_id' => $item->id])->save();

            return ['ok' => true, 'approval_item' => $item->fresh(['branch', 'maker', 'decider'])];
        });
    }

    private function hasActiveSettlement(string $tenantId, SupplierBill $bill): bool
    {
        $hasActiveBySubject = ApprovalItem::query()
            ->where('tenant_id', $tenantId)
            ->where('subject_type', 'AP_SETTLEMENT')
            ->where('subject_id', $bill->id)
            ->whereIn('status', ['PENDING', 'ESCALATED', 'REQUEST_CHANGES'])
            ->exists();

        if ($hasActiveBySubject) {
            return true;
        }

        if ($bill->settlement_approval_item_id === null) {
            return false;
        }

        return ApprovalItem::query()
            ->where('tenant_id', $tenantId)
            ->where('id', $bill->settlement_approval_item_id)
            ->whereIn('status', ['PENDING', 'ESCALATED', 'REQUEST_CHANGES'])
            ->exists();
    }
}
