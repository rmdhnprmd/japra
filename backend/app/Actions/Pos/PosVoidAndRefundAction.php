<?php

declare(strict_types=1);

namespace App\Actions\Pos;

use App\Contracts\Payment\PaymentGatewayInterface;
use App\Data\StructuredBlockPayload;
use App\Enums\RuleCode;
use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\PaymentTransaction;
use App\Models\PosOrder;
use App\Models\PosOrderLine;
use App\Models\PosRefund;
use App\Models\PosRefundLine;
use App\Models\PosShift;
use App\Models\PosVoid;
use App\Models\Tenant;
use App\Models\TenantPaymentConfig;
use App\Models\User;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\Inventory\MovingAverageValuationService;
use App\Services\Pos\PosDeviceAuthService;
use App\Services\Security\PinSecurityService;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\DocumentNumberGenerator;
use App\Services\Sod\SodRuleEngine;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Handles Same-Shift POS Void (BM 6-digit PIN + offline/shift quota + immutable pos_voids + reversal GL)
 * and Cross-Shift Refund (Online Only + Tier 2 TA Approval Inbox + per-line stock condition).
 */
final class PosVoidAndRefundAction
{
    public function __construct(
        private readonly PinSecurityService $pinSecurity,
        private readonly MovingAverageValuationService $valuation,
        private readonly LedgerPostingService $ledger,
        private readonly ApprovalWorkflowService $approvalWorkflow,
        private readonly SodRuleEngine $sodEngine,
        private readonly PaymentGatewayInterface $gateway,
        private readonly DocumentNumberGenerator $numberGenerator,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * Same-shift void with Branch Manager 6-digit Step-Up PIN and Cover-Shift SoD self-void guard.
     *
     * @param  array<string, mixed>  $data
     * @return array{ok: true, void: PosVoid}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function voidSameShiftOrder(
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

        if (PosVoid::query()->where('tenant_id', $tenant->id)->where('pos_order_id', $order->id)->exists()) {
            return ['ok' => false, 'status' => Response::HTTP_CONFLICT, 'error' => 'ORDER_ALREADY_VOIDED', 'message' => "Receipt {$order->receipt_number} has already been voided."];
        }

        $shift = PosShift::query()->where('tenant_id', $tenant->id)->find($order->pos_shift_id);
        if (! $shift instanceof PosShift || $shift->status !== 'OPEN') {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'SHIFT_CLOSED_USE_CROSS_SHIFT_REFUND',
                'message' => 'Same-Shift Void is only allowed while the order shift is OPEN. Use Cross-Shift Refund instead.',
            ];
        }

        $pin = trim((string) ($data['manager_pin'] ?? ''));
        $authorizer = $this->resolveAuthorizerByPin($tenant->id, $branch->id, $pin, $data['authorizer_user_id'] ?? null);
        if (! $authorizer instanceof User) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'INVALID_MANAGER_PIN',
                'message' => 'Valid 6-digit Branch Manager POS PIN is required to authorize Same-Shift Void.',
            ];
        }

        // PRD 17 §6.3: Manager cannot self-authorize void on their own Cover Shift receipt
        if ($shift->is_cover_shift && $order->cashier_user_id === $authorizer->id && ! $authorizer->isTenantAdmin()) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => $this->sodEngine->selfApprovalGuard((string) $order->cashier_user_id, $authorizer->id),
            ];
        }

        $isOfflineTagged = (bool) ($data['is_offline_void'] ?? false);
        if ($isOfflineTagged) {
            $existingVoidsCount = PosVoid::query()->where('tenant_id', $tenant->id)->where('pos_shift_id', $shift->id)->count();
            $existingVoidsAmount = (float) PosVoid::query()->where('tenant_id', $tenant->id)->where('pos_shift_id', $shift->id)->sum('voided_amount');

            if (
                $existingVoidsCount >= PosDeviceAuthService::OFFLINE_VOID_MAX_ITEMS_PER_SHIFT
                || ($existingVoidsAmount + (float) $order->total_amount) > PosDeviceAuthService::OFFLINE_VOID_MAX_AMOUNT_PER_SHIFT
            ) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_FORBIDDEN,
                    'block' => new StructuredBlockPayload(
                        ruleCode: RuleCode::POS_OFFLINE_QUOTA_EXCEEDED,
                        responseCategory: RuleCode::POS_OFFLINE_QUOTA_EXCEEDED->category(),
                        i18nKey: 'pos.offline.quota_exceeded',
                        userMessage: 'Offline void quota exceeded (max 3 items / Rp 200.000 per shift).',
                        nextStepActor: 'BRANCH_MANAGER',
                    ),
                ];
            }
        }

        $order->loadMissing('lines');

        $void = DB::transaction(function () use ($tenant, $branch, $actor, $authorizer, $order, $shift, $data, $ipAddress): PosVoid {
            $totalCogs = 0.0;
            foreach ($order->lines as $line) {
                $this->valuation->recordInbound(
                    tenantId: $tenant->id,
                    branchId: $branch->id,
                    productId: $line->product_id,
                    inQty: (float) $line->base_qty,
                    inUnitCost: (float) $line->cogs_unit_cost,
                    movementType: 'POS_VOID',
                    referenceType: 'POS_ORDER',
                    referenceId: $order->id,
                );
                $totalCogs += round((float) $line->base_qty * (float) $line->cogs_unit_cost, 4);
            }

            $revAmount = round((float) $order->total_amount - (float) $order->tax_amount, 4);
            $taxAmount = round((float) $order->tax_amount, 4);
            $creditCoa = $order->payment_method === 'CASH' ? SystemCoaCatalog::CASH : SystemCoaCatalog::XENDIT_CLEARING;

            $lines = [
                ['coa_code' => SystemCoaCatalog::SALES_RETURNS, 'debit' => $revAmount, 'memo' => "Same-shift POS void {$order->receipt_number}"],
            ];
            if ($taxAmount > 0.0001) {
                $lines[] = ['coa_code' => SystemCoaCatalog::VAT_OUTPUT, 'debit' => $taxAmount, 'memo' => "Void tax reversal {$order->receipt_number}"];
            }
            $lines[] = ['coa_code' => $creditCoa, 'credit' => (float) $order->total_amount, 'memo' => "Refund voided {$order->payment_method} {$order->receipt_number}"];

            if ($totalCogs > 0.0001) {
                $lines[] = ['coa_code' => SystemCoaCatalog::INVENTORY, 'debit' => round($totalCogs, 4), 'memo' => 'Restock voided POS items'];
                $lines[] = ['coa_code' => SystemCoaCatalog::COGS, 'credit' => round($totalCogs, 4), 'memo' => 'Reverse COGS on POS void'];
            }

            $je = $this->ledger->post(
                tenantId: $tenant->id,
                branchId: $branch->id,
                actorId: $authorizer->id,
                sourceType: 'POS_VOID',
                sourceId: $order->id,
                description: "Same-Shift POS Void {$order->receipt_number}",
                lines: $lines,
            );

            $void = PosVoid::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'branch_id' => $branch->id,
                'pos_shift_id' => $shift->id,
                'pos_order_id' => $order->id,
                'client_generated_uuid' => $data['client_generated_uuid'] ?? null,
                'void_number' => $this->numberGenerator->next($tenant->id, 'pos_voids', 'void_number', 'VOD'),
                'voided_amount' => $order->total_amount,
                'tax_reversal_amount' => $order->tax_amount,
                'reason' => trim((string) $data['reason']),
                'requested_by_user_id' => $actor->id,
                'authorized_by_user_id' => $authorizer->id,
                'used_offline_pin' => false,
                'was_revoked_pin' => false,
                'reversal_journal_entry_id' => $je->id,
                'voided_at' => now(),
                'is_sample_data' => false,
            ]);

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branch->id,
                actorId: $authorizer->id,
                eventType: 'POS_ORDER_VOIDED',
                targetType: 'pos_void',
                targetId: $void->id,
                auditMetadata: [
                    'pos_order_id' => $order->id,
                    'receipt_number' => $order->receipt_number,
                    'voided_amount' => (float) $order->total_amount,
                    'requested_by' => $actor->id,
                ],
                ipAddress: $ipAddress,
            );

            return $void;
        });

        return ['ok' => true, 'void' => $void];
    }

    /**
     * Submits an Online-Only Cross-Shift Refund (RFD-{BranchCode}-{Seq}) to Tier 2 Tenant Admin Approval Inbox.
     *
     * @param  array<string, mixed>  $data
     * @return array{ok: true, refund: PosRefund, approval_item_id: string}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function submitCrossShiftRefund(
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

        $shift = PosShift::query()->where('tenant_id', $tenant->id)->find($order->pos_shift_id);
        if ($shift instanceof PosShift && $shift->status === 'OPEN') {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'ORDER_SHIFT_STILL_OPEN_USE_VOID',
                'message' => 'Cross-shift refund is only allowed for receipts from a closed shift. Use Same-Shift Void for an active shift.',
            ];
        }

        if (PosVoid::query()->where('tenant_id', $tenant->id)->where('pos_order_id', $order->id)->exists()) {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'ORDER_VOIDED', 'message' => 'Cannot refund a voided POS receipt.'];
        }

        $order->loadMissing('lines');
        $alreadyRefunded = (float) PosRefund::query()
            ->where('tenant_id', $tenant->id)
            ->where('pos_order_id', $order->id)
            ->whereIn('status', ['PENDING_APPROVAL', 'APPROVED', 'PROCESSED'])
            ->sum('refund_amount');

        $lineRecords = [];
        $totalRefund = 0.0;
        $taxReversal = 0.0;
        $conditions = [];

        foreach ((array) $data['lines'] as $reqLine) {
            /** @var PosOrderLine|null $orderLine */
            $orderLine = $order->lines->firstWhere('id', (string) $reqLine['pos_order_line_id']);
            if (! $orderLine instanceof PosOrderLine) {
                return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'INVALID_ORDER_LINE', 'message' => 'Refund line does not belong to this POS receipt.'];
            }

            $qty = round((float) $reqLine['qty'], 4);
            $prevQty = (float) DB::table('pos_refund_lines as prl')
                ->join('pos_refunds as pr', 'pr.id', '=', 'prl.pos_refund_id')
                ->where('pr.tenant_id', $tenant->id)
                ->where('pr.pos_order_id', $order->id)
                ->whereIn('pr.status', ['PENDING_APPROVAL', 'APPROVED', 'PROCESSED'])
                ->where('prl.pos_order_line_id', $orderLine->id)
                ->sum('prl.qty');

            if ($qty <= 0.0 || ($prevQty + $qty) > ((float) $orderLine->qty + 0.0001)) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'REFUND_QTY_EXCEEDS_SOLD',
                    'message' => 'Refund quantity exceeds remaining refundable quantity on the receipt.',
                ];
            }

            $conversion = (float) $orderLine->qty > 0.0 ? ((float) $orderLine->base_qty / (float) $orderLine->qty) : 1.0;
            $baseQty = round($qty * $conversion, 4);
            $unitGross = (float) $orderLine->qty > 0.0 ? ((float) $orderLine->line_total / (float) $orderLine->qty) : (float) $orderLine->unit_price_snapshot;
            $lineNet = round($qty * $unitGross, 4);
            $taxRate = (float) $orderLine->tax_rate_snapshot;
            $lineTax = $branch->is_tax_inclusive
                ? round($lineNet - ($lineNet / (1.0 + $taxRate)), 4)
                : round($lineNet * $taxRate, 4);
            $lineTotal = $branch->is_tax_inclusive ? $lineNet : round($lineNet + $lineTax, 4);

            $cond = strtoupper((string) $reqLine['return_condition']);
            $conditions[$cond] = true;
            $totalRefund += $lineTotal;
            $taxReversal += $lineTax;

            $lineRecords[] = [
                'order_line' => $orderLine,
                'condition' => $cond,
                'qty' => $qty,
                'base_qty' => $baseQty,
                'unit_price' => (float) $orderLine->unit_price_snapshot,
                'tax_rate' => $taxRate,
                'line_total' => $lineTotal,
            ];
        }

        if (($alreadyRefunded + $totalRefund) > ((float) $order->total_amount + 0.01)) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'REFUND_EXCEEDS_ORDER_TOTAL',
                'message' => 'Cumulative refund amount cannot exceed original POS receipt total.',
            ];
        }

        $overallCondition = count($conditions) > 1 ? 'MIXED' : (string) array_key_first($conditions);
        $refundMethod = $order->payment_method === 'CASH'
            ? 'CASH'
            : (strtoupper((string) ($data['refund_method'] ?? 'XENDIT_REFUND')));

        $refundNumber = $this->numberGenerator->next($tenant->id, 'pos_refunds', 'refund_number', "RFD-{$branch->code}");

        $res = DB::transaction(function () use ($tenant, $branch, $actor, $order, $refundNumber, $overallCondition, $refundMethod, $totalRefund, $taxReversal, $lineRecords, $data, $ipAddress): array {
            $refund = PosRefund::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'branch_id' => $branch->id,
                'pos_order_id' => $order->id,
                'refund_number' => $refundNumber,
                'stock_condition' => $overallCondition,
                'refund_method' => $refundMethod,
                'refund_amount' => number_format($totalRefund, 4, '.', ''),
                'tax_reversal_amount' => number_format($taxReversal, 4, '.', ''),
                'status' => 'PENDING_APPROVAL',
                'reason' => trim((string) $data['reason']),
                'requested_by' => $actor->id,
            ]);

            foreach ($lineRecords as $lr) {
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
                'subject_summary' => "Cross-Shift POS Refund {$refund->refund_number} for {$order->receipt_number} ({$overallCondition}, {$refundMethod})",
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

        return $res;
    }

    public function applyApprovedRefund(ApprovalItem $item, string $outcome, User $taActor): void
    {
        $refund = PosRefund::query()
            ->where('tenant_id', $item->tenant_id)
            ->with(['lines', 'order.lines'])
            ->lockForUpdate()
            ->find($item->subject_id);

        if (! $refund instanceof PosRefund || $refund->status !== 'PENDING_APPROVAL') {
            return;
        }

        if ($outcome === 'REJECTED') {
            $refund->forceFill(['status' => 'REJECTED'])->save();

            return;
        }

        if ($outcome !== 'APPROVED') {
            return;
        }

        $xenditRefundId = null;
        if ($refund->refund_method === 'XENDIT_REFUND' && $refund->order !== null) {
            $tx = PaymentTransaction::query()
                ->where('tenant_id', $refund->tenant_id)
                ->where('pos_order_id', $refund->order->id)
                ->first();

            if ($tx instanceof PaymentTransaction) {
                $payCfg = TenantPaymentConfig::query()->where('tenant_id', $refund->tenant_id)->first();
                $gwRes = $this->gateway->refundPayment($tx->xendit_id, (float) $refund->refund_amount, $refund->reason, $payCfg?->xendit_sub_account_id);
                $xenditRefundId = $gwRes['refund_id'];
            }
        }

        $availableCost = 0.0;
        $quarantineCost = 0.0;

        foreach ($refund->lines as $rLine) {
            $origLine = $refund->order?->lines->firstWhere('id', $rLine->pos_order_line_id);
            $unitCost = $origLine ? (float) $origLine->cogs_unit_cost : 0.0;
            $lineCost = round((float) $rLine->base_qty * $unitCost, 4);

            if ($rLine->return_condition === 'AVAILABLE_STOCK') {
                $this->valuation->recordInbound(
                    tenantId: $refund->tenant_id,
                    branchId: $refund->branch_id,
                    productId: $rLine->product_id,
                    inQty: (float) $rLine->base_qty,
                    inUnitCost: $unitCost,
                    movementType: 'POS_REFUND',
                    referenceType: 'POS_REFUND',
                    referenceId: $refund->id,
                );
                $availableCost += $lineCost;
            } else {
                $quarantineCost += $lineCost;
            }
        }

        $refundAmount = round((float) $refund->refund_amount, 4);
        $taxReversal = round((float) $refund->tax_reversal_amount, 4);
        $salesReturn = round(max(0.0, $refundAmount - $taxReversal), 4);
        $creditCoa = match ($refund->refund_method) {
            'XENDIT_REFUND' => SystemCoaCatalog::XENDIT_CLEARING,
            'BANK_TRANSFER' => SystemCoaCatalog::BANK,
            default => SystemCoaCatalog::CASH,
        };

        $lines = [
            ['coa_code' => SystemCoaCatalog::SALES_RETURNS, 'debit' => $salesReturn, 'memo' => "Cross-shift POS refund {$refund->refund_number}"],
        ];
        if ($taxReversal > 0.0001) {
            $lines[] = ['coa_code' => SystemCoaCatalog::VAT_OUTPUT, 'debit' => $taxReversal, 'memo' => "Refund output tax reversal {$refund->refund_number}"];
        }
        $lines[] = ['coa_code' => $creditCoa, 'credit' => $refundAmount, 'memo' => "Refund payout {$refund->refund_method} ({$refund->refund_number})"];

        if ($availableCost > 0.0001) {
            $lines[] = ['coa_code' => SystemCoaCatalog::INVENTORY, 'debit' => round($availableCost, 4), 'memo' => 'Returned items to available stock'];
            $lines[] = ['coa_code' => SystemCoaCatalog::COGS, 'credit' => round($availableCost, 4), 'memo' => 'Reverse COGS for returned available stock'];
        }
        if ($quarantineCost > 0.0001) {
            $lines[] = ['coa_code' => SystemCoaCatalog::INVENTORY_SHRINKAGE, 'debit' => round($quarantineCost, 4), 'memo' => 'Damaged / quarantined return loss'];
            $lines[] = ['coa_code' => SystemCoaCatalog::COGS, 'credit' => round($quarantineCost, 4), 'memo' => 'Reverse COGS for damaged quarantine return'];
        }

        $je = $this->ledger->post(
            tenantId: $refund->tenant_id,
            branchId: $refund->branch_id,
            actorId: $taActor->id,
            sourceType: 'POS_REFUND',
            sourceId: $refund->id,
            description: "Cross-Shift POS Refund {$refund->refund_number}",
            lines: $lines,
        );

        $refund->forceFill([
            'status' => 'PROCESSED',
            'approved_by' => $taActor->id,
            'reversal_journal_entry_id' => $je->id,
            'xendit_refund_id' => $xenditRefundId,
            'processed_at' => now(),
        ])->save();
    }

    private function resolveAuthorizerByPin(string $tenantId, string $branchId, string $pin, mixed $explicitId = null): ?User
    {
        if ($pin === '') {
            return null;
        }

        $candidates = User::query()
            ->where('tenant_id', $tenantId)
            ->where('status', 'ACTIVE')
            ->when($explicitId !== null && $explicitId !== '', static fn ($q) => $q->where('id', (string) $explicitId))
            ->where(static function ($q) use ($branchId): void {
                $q->where('branch_id', $branchId)->orWhere('acting_as_bm_branch_id', $branchId);
            })
            ->with('roles')
            ->get();

        foreach ($candidates as $u) {
            if (! $u->hasRole('BRANCH_MANAGER') && $u->acting_as_bm_branch_id !== $branchId && ! $u->isTenantAdmin()) {
                continue;
            }
            if ($this->pinSecurity->verifyPosPin($u, $pin)) {
                return $u;
            }
        }

        return null;
    }
}
