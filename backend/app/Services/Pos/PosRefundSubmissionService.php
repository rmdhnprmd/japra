<?php

declare(strict_types=1);

namespace App\Services\Pos;

use App\Data\StructuredBlockPayload;
use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\PosOrder;
use App\Models\PosRefund;
use App\Models\PosRefundLine;
use App\Models\PosShift;
use App\Models\PosVoid;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\Shared\DocumentNumberGenerator;
use App\Services\Sod\SodRuleEngine;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Submits Online-Only Cross-Shift Refunds (`RFD-{BranchCode}-{Seq}`) to Tier 2 Tenant Admin Approval Inbox.
 */
final class PosRefundSubmissionService
{
    public function __construct(
        private readonly PosRefundLineCalculator $lineCalculator,
        private readonly ApprovalWorkflowService $approvalWorkflow,
        private readonly SodRuleEngine $sodEngine,
        private readonly DocumentNumberGenerator $numberGenerator,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, refund: PosRefund, approval_item_id: string}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function submit(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        PosOrder $order,
        array $data,
        ?string $ipAddress = null,
    ): array {
        if ($order->branch_id !== $branch->id) {
            return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $this->sodEngine->branchContextMismatch($branch->id, $order->branch_id)];
        }

        return DB::transaction(function () use ($tenant, $branch, $actor, $order, $data, $ipAddress): array {
            DB::statement("SELECT pg_advisory_xact_lock(('x' || substr(md5(?), 1, 15))::bit(60)::bigint)", ["pos_order:{$order->id}"]);

            $lockedOrder = PosOrder::query()
                ->where('tenant_id', $tenant->id)
                ->with('lines')
                ->findOrFail($order->id);

            $shift = PosShift::query()->where('tenant_id', $tenant->id)->find($lockedOrder->pos_shift_id);
            if ($shift instanceof PosShift && $shift->status === 'OPEN') {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'ORDER_SHIFT_STILL_OPEN_USE_VOID',
                    'message' => 'Cross-shift refund is only allowed for receipts from a closed shift. Use Same-Shift Void for an active shift.',
                ];
            }

            if (PosVoid::query()->where('tenant_id', $tenant->id)->where('pos_order_id', $lockedOrder->id)->exists()) {
                return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'ORDER_VOIDED', 'message' => 'Cannot refund a voided POS receipt.'];
            }

            $calc = $this->lineCalculator->calculate($tenant, $branch, $lockedOrder, (array) $data['lines']);
            if (! $calc['ok']) {
                return $calc;
            }

            $totalRefund = $calc['total_refund'];
            $taxReversal = $calc['tax_reversal'];
            $overallCondition = $calc['overall_condition'];
            $refundMethod = $lockedOrder->payment_method === 'CASH'
                ? 'CASH'
                : (strtoupper((string) ($data['refund_method'] ?? 'XENDIT_REFUND')));

            $refundNumber = $this->numberGenerator->next($tenant->id, 'pos_refunds', 'refund_number', "RFD-{$branch->code}");
            $refund = PosRefund::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'branch_id' => $branch->id,
                'pos_order_id' => $lockedOrder->id,
                'refund_number' => $refundNumber,
                'stock_condition' => $overallCondition,
                'refund_method' => $refundMethod,
                'refund_amount' => number_format($totalRefund, 4, '.', ''),
                'tax_reversal_amount' => number_format($taxReversal, 4, '.', ''),
                'status' => 'PENDING_APPROVAL',
                'reason' => trim((string) $data['reason']),
                'requested_by' => $actor->id,
            ]);

            foreach ($calc['line_records'] as $lr) {
                PosRefundLine::create([
                    'id' => Uuid::v7()->toRfc4122(),
                    'tenant_id' => $tenant->id,
                    'pos_refund_id' => $refund->id,
                    'pos_order_line_id' => $lr['order_line']->id,
                    'product_id' => $lr['order_line']->product_id,
                    'return_condition' => $lr['condition'],
                    'qty' => number_format($lr['qty'], 4, '.', ''),
                    'base_qty' => number_format($lr['base_qty'], 4, '.', ''),
                    'unit_price_snapshot' => number_format($lr['unit_price'], 4, '.', ''),
                    'tax_rate_snapshot' => number_format($lr['tax_rate'], 4, '.', ''),
                    'line_total' => number_format($lr['line_total'], 4, '.', ''),
                ]);
            }

            $approval = $this->approvalWorkflow->submit($tenant, $actor, $branch, [
                'subject_type' => 'POS_REFUND',
                'subject_id' => $refund->id,
                'subject_reference' => $refund->refund_number,
                'subject_summary' => "Cross-Shift POS Refund {$refund->refund_number} for {$lockedOrder->receipt_number} ({$overallCondition}, {$refundMethod})",
                'amount' => $totalRefund,
            ], $ipAddress);

            if (! $approval['ok']) {
                return ['ok' => false, 'status' => $approval['status'], 'block' => $approval['block']];
            }

            /** @var ApprovalItem $item */
            $item = $approval['item'];
            // PRD 04: All Cross-Shift POS refunds escalate to Tier 2 Tenant Admin
            $item->forceFill(['tier_level' => 2, 'status' => 'ESCALATED'])->save();
            $refund->forceFill(['approval_item_id' => $item->id])->save();

            return ['ok' => true, 'refund' => $refund->fresh('lines'), 'approval_item_id' => $item->id];
        });
    }
}
