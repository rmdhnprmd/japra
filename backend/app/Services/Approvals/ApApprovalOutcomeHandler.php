<?php

declare(strict_types=1);

namespace App\Services\Approvals;

use App\Actions\Finance\PayApAction;
use App\Actions\Finance\VerifyThreeWayMatchAction;
use App\Models\ApprovalItem;
use App\Models\SupplierBill;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\ApSodRoutingService;
use App\Services\Assets\CapitalizeSupplierBillAssetsService;
use Illuminate\Contracts\Container\Container;
use Illuminate\Support\Facades\DB;

final class ApApprovalOutcomeHandler
{
    public function __construct(
        private readonly Container $container,
        private readonly ApSodRoutingService $apRouting,
        private readonly SettlementAccountResolver $accountResolver,
    ) {}

    /**
     * @param  array<string, mixed>  $input
     */
    public function handleSupplierBill(ApprovalItem $item, string $outcome, User $actor, array $input, ?string $ipAddress): bool
    {
        return DB::transaction(function () use ($item, $outcome, $actor, $input, $ipAddress): bool {
            $bill = SupplierBill::query()
                ->where('tenant_id', $item->tenant_id)
                ->lockForUpdate()
                ->find($item->subject_id);

            if (! $bill instanceof SupplierBill) {
                return true;
            }

            if ($bill->status !== 'VERIFIED') {
                throw new \InvalidArgumentException("Supplier Bill {$bill->bill_number} is no longer VERIFIED (current: {$bill->status}).");
            }

            if ($outcome === 'APPROVED') {
                $bill->forceFill([
                    'status' => 'APPROVED',
                    'approved_by' => $actor->id,
                    'approved_at' => now(),
                ])->save();

                $this->container->make(CapitalizeSupplierBillAssetsService::class)
                    ->autoCapitalizeOnBillApproval($bill, $actor, $ipAddress);

                $settlement = isset($input['settlement']) && is_array($input['settlement']) ? $input['settlement'] : null;
                if ($settlement !== null) {
                    $this->settleSupplierBill($item, $bill, $actor, $settlement, $ipAddress);
                }
            } elseif ($outcome === 'REJECTED') {
                $this->container->make(VerifyThreeWayMatchAction::class)->reverseAccrualJournal(
                    tenantId: $item->tenant_id,
                    branchId: $bill->branch_id,
                    actorId: $actor->id,
                    bill: $bill,
                    reason: 'Approval rejected',
                );
                $bill->forceFill(['status' => 'CANCELLED'])->save();
            } elseif ($outcome === 'REQUEST_CHANGES') {
                $this->container->make(VerifyThreeWayMatchAction::class)->reverseAccrualJournal(
                    tenantId: $item->tenant_id,
                    branchId: $bill->branch_id,
                    actorId: $actor->id,
                    bill: $bill,
                    reason: 'Changes requested in approval',
                );
                $bill->forceFill([
                    'status' => 'DRAFT',
                    'verified_by' => null,
                    'verified_at' => null,
                ])->save();
            }

            return true;
        });
    }

    /**
     * @param  array<string, mixed>  $input
     */
    public function handleSupplierBillVerify(ApprovalItem $item, string $outcome, User $actor, array $input, ?string $ipAddress): bool
    {
        $bill = SupplierBill::query()
            ->where('tenant_id', $item->tenant_id)
            ->lockForUpdate()
            ->find($item->subject_id);

        if (! $bill instanceof SupplierBill) {
            return true;
        }

        if ($bill->status !== 'PENDING_VERIFICATION') {
            throw new \InvalidArgumentException("Supplier Bill {$bill->bill_number} is no longer PENDING_VERIFICATION (current: {$bill->status}).");
        }

        if ($outcome === 'APPROVED') {
            if ($bill->purchase_order_id !== null) {
                DB::statement(
                    "SELECT pg_advisory_xact_lock(('x' || substr(md5(?), 1, 15))::bit(60)::bigint)",
                    ["po_three_way_match:{$bill->purchase_order_id}"],
                );
            }

            $match = $this->apRouting->evaluateThreeWayMatch($bill);
            if (! $match['matched']) {
                throw new \InvalidArgumentException($match['mismatch_reason'] ?? '3-Way Match mismatch prevented bill approval.');
            }

            $this->container->make(VerifyThreeWayMatchAction::class)->postAccrualJournal($item->tenant_id, $bill->branch_id, $actor->id, $bill, $match);
            $bill->forceFill([
                'status' => 'APPROVED',
                'verified_by' => $actor->id,
                'verified_at' => now(),
                'approved_by' => $actor->id,
                'approved_at' => now(),
            ])->save();

            $this->container->make(CapitalizeSupplierBillAssetsService::class)
                ->autoCapitalizeOnBillApproval($bill, $actor, $ipAddress);

            $settlement = isset($input['settlement']) && is_array($input['settlement']) ? $input['settlement'] : null;
            if ($settlement !== null) {
                $this->settleSupplierBill($item, $bill, $actor, $settlement, $ipAddress);
            }
        } elseif ($outcome === 'REJECTED') {
            $bill->forceFill(['status' => 'CANCELLED'])->save();
        } elseif ($outcome === 'REQUEST_CHANGES') {
            $bill->forceFill(['status' => 'DRAFT'])->save();
        }

        return true;
    }

    /**
     * @param  array<string, mixed>  $input
     */
    public function handleApSettlement(ApprovalItem $item, string $outcome, User $actor, array $input, ?string $ipAddress): bool
    {
        $bill = SupplierBill::query()
            ->where('tenant_id', $item->tenant_id)
            ->lockForUpdate()
            ->find($item->subject_id);

        if (! $bill instanceof SupplierBill) {
            return true;
        }

        if ($outcome === 'APPROVED') {
            $settlement = isset($input['settlement']) && is_array($input['settlement']) ? $input['settlement'] : null;
            if ($settlement === null) {
                throw new \InvalidArgumentException('Cash/Bank settlement details (account, payment date, reference) are required for AP Emergency Settlement.');
            }
            $this->settleSupplierBill($item, $bill, $actor, $settlement, $ipAddress);
        } elseif (in_array($outcome, ['REJECTED', 'REQUEST_CHANGES'], true)) {
            $bill->forceFill(['settlement_approval_item_id' => null])->save();
        }

        return true;
    }

    /**
     * @param  array<string, mixed>  $settlement
     */
    private function settleSupplierBill(ApprovalItem $item, SupplierBill $bill, User $actor, array $settlement, ?string $ipAddress): void
    {
        $tenant = Tenant::query()->findOrFail($item->tenant_id);
        $account = $this->accountResolver->resolveActiveForBranch($item->tenant_id, $bill->branch_id, $settlement);
        $openAmount = max(0.0, round((float) $bill->total_amount - (float) $bill->paid_amount, 4));
        $requested = isset($item->action_payload['amount']) ? (float) $item->action_payload['amount'] : $openAmount;
        $payAmount = min($openAmount, max(0.0, round($requested, 4)));

        if ($payAmount <= 0.0) {
            throw new \InvalidArgumentException('Supplier bill has no remaining open AP balance.');
        }

        $this->container->make(PayApAction::class)->applyPayment(
            tenant: $tenant,
            actor: $actor,
            bill: $bill,
            account: $account,
            payAmount: $payAmount,
            paymentDate: (string) ($settlement['payment_date'] ?? now()->toDateString()),
            reference: (string) ($settlement['transfer_reference'] ?? 'TA-APPROVAL-SETTLEMENT'),
            notes: $settlement['proof_note'] ?? $item->decision_notes,
            isEmergencyTaSettlement: $actor->isTenantAdmin(),
            ipAddress: $ipAddress,
        );
    }
}
