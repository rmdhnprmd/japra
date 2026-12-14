<?php

declare(strict_types=1);

namespace App\Actions\Purchasing;

use App\Actions\Finance\ApPaymentSodGuard;
use App\Exceptions\DomainBlockException;
use App\Models\ApPayment;
use App\Models\ApPaymentAllocation;
use App\Models\Branch;
use App\Models\CashBankAccount;
use App\Models\Supplier;
use App\Models\SupplierBill;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\ApSodRoutingService;
use App\Services\Sod\SodRuleEngine;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Validates, locks, and applies AP Payment bill allocations in deterministic ID order.
 */
final class ApPaymentAllocationHelper
{
    public function __construct(
        private readonly ApSodRoutingService $apRouting,
        private readonly ApPaymentSodGuard $paymentSodGuard,
        private readonly SodRuleEngine $sodEngine,
    ) {}

    /**
     * @return array{ok: true, items: list<array{supplier_bill_id: string, amount: float}>, allocated_total: float}|array{ok: false, failure: array{ok: false, status: int, error: string, message: string}}
     */
    public function normalizeAllocations(mixed $rawAllocations): array
    {
        if (! is_array($rawAllocations) || $rawAllocations === []) {
            return ['ok' => true, 'items' => [], 'allocated_total' => 0.0];
        }

        $seen = [];
        $items = [];
        $allocatedTotal = 0.0;

        foreach ($rawAllocations as $row) {
            if (! is_array($row)) {
                continue;
            }
            $billId = isset($row['supplier_bill_id']) ? trim((string) $row['supplier_bill_id']) : '';
            $amount = round((float) ($row['amount'] ?? 0), 4);

            if ($billId === '') {
                return ['ok' => false, 'failure' => $this->fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'INVALID_BILL_ALLOCATION', 'Each allocation row must include a valid supplier_bill_id.')];
            }
            if (isset($seen[$billId])) {
                return ['ok' => false, 'failure' => $this->fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'DUPLICATE_BILL_ALLOCATION', 'Duplicate Supplier Bill entries are not allowed in AP payment allocations.')];
            }
            if ($amount <= 0.0) {
                return ['ok' => false, 'failure' => $this->fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'INVALID_AP_PAYMENT_AMOUNT', 'Each bill allocation amount must be greater than 0.')];
            }

            $seen[$billId] = true;
            $items[] = ['supplier_bill_id' => $billId, 'amount' => $amount];
            $allocatedTotal = round($allocatedTotal + $amount, 4);
        }

        return ['ok' => true, 'items' => $items, 'allocated_total' => $allocatedTotal];
    }

    /**
     * Locks allocated bills in sorted ID order and enforces supplier, branch, SoD, and open balance guards.
     *
     * @param  list<array{supplier_bill_id: string, amount: float}>  $allocations
     * @return Collection<string, SupplierBill>
     */
    public function lockAndValidateBills(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        Supplier $supplier,
        array $allocations,
    ): Collection {
        if ($allocations === []) {
            return collect();
        }

        $sortedIds = array_values(array_map(static fn (array $item): string => $item['supplier_bill_id'], $allocations));
        sort($sortedIds);

        $lockedBills = SupplierBill::query()
            ->where('tenant_id', $tenant->id)
            ->whereIn('id', $sortedIds)
            ->orderBy('id')
            ->lockForUpdate()
            ->get()
            ->keyBy('id');

        foreach ($allocations as $item) {
            /** @var ?SupplierBill $bill */
            $bill = $lockedBills->get($item['supplier_bill_id']);
            if (! $bill instanceof SupplierBill) {
                throw new ApPaymentAbortException($this->fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'INVALID_BILL_ALLOCATION', 'One or more selected Supplier Bills could not be found.'));
            }
            if ($bill->branch_id !== $branch->id) {
                throw new DomainBlockException($this->sodEngine->branchContextMismatch($branch->id, $bill->branch_id), Response::HTTP_FORBIDDEN);
            }
            if ($bill->supplier_id !== $supplier->id) {
                throw new ApPaymentAbortException($this->fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'INVALID_BILL_ALLOCATION', "Supplier Bill {$bill->bill_number} does not belong to supplier {$supplier->name}."));
            }
            if (! in_array($bill->status, ['APPROVED', 'PARTIALLY_PAID'], true)) {
                throw new ApPaymentAbortException($this->fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'BILL_NOT_PAYABLE', "Supplier Bill {$bill->bill_number} must be APPROVED or PARTIALLY_PAID before payment (current: {$bill->status})."));
            }
            if ($bill->created_by === $actor->id) {
                throw new DomainBlockException($this->sodEngine->selfApprovalGuard($bill->created_by, $actor->id), Response::HTTP_FORBIDDEN);
            }

            $path = $this->apRouting->resolvePath($tenant->id, $bill);
            if ($sodError = $this->paymentSodGuard->enforce($tenant, $actor, $bill, $path, $item['amount'])) {
                throw new ApPaymentAbortException($sodError);
            }

            $openBalance = max(0.0, round((float) $bill->total_amount - (float) $bill->paid_amount - (float) $bill->debited_amount, 4));
            if ($item['amount'] > ($openBalance + 0.0001)) {
                throw new ApPaymentAbortException($this->fail(
                    Response::HTTP_UNPROCESSABLE_ENTITY,
                    'INVALID_AP_PAYMENT_AMOUNT',
                    sprintf('Allocation amount (Rp %s) for %s exceeds open AP balance (Rp %s).', number_format($item['amount'], 0, ',', '.'), $bill->bill_number, number_format($openBalance, 0, ',', '.')),
                ));
            }
        }

        return $lockedBills;
    }

    /**
     * @param  list<array{supplier_bill_id: string, amount: float}>  $allocations
     * @param  Collection<string, SupplierBill>  $lockedBills
     * @return list<array{supplier_bill_id: string, bill_number: string, allocated_amount: float}>
     */
    public function applyAllocations(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        ApPayment $payment,
        CashBankAccount $account,
        string $reference,
        Carbon $now,
        array $allocations,
        Collection $lockedBills,
    ): array {
        $summary = [];

        foreach ($allocations as $item) {
            /** @var SupplierBill $bill */
            $bill = $lockedBills->get($item['supplier_bill_id']);
            $allocAmount = $item['amount'];

            ApPaymentAllocation::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'branch_id' => $branch->id,
                'ap_payment_id' => $payment->id,
                'supplier_bill_id' => $bill->id,
                'allocated_amount' => number_format($allocAmount, 4, '.', ''),
                'allocated_by' => $actor->id,
                'allocated_at' => $now,
                'is_sample_data' => (bool) $bill->is_sample_data,
            ]);

            $newPaid = round((float) $bill->paid_amount + $allocAmount, 4);
            $fullyPaid = (round($newPaid + (float) $bill->debited_amount, 4) + 0.0001) >= (float) $bill->total_amount;

            $bill->forceFill([
                'paid_amount' => number_format($newPaid, 4, '.', ''),
                'status' => $fullyPaid ? 'PAID' : 'PARTIALLY_PAID',
                'paid_by' => $actor->id,
                'paid_at' => $now,
                'last_payment_reference' => $reference,
                'last_paid_cash_bank_account_id' => $account->id,
            ])->save();

            $summary[] = ['supplier_bill_id' => $bill->id, 'bill_number' => $bill->bill_number, 'allocated_amount' => $allocAmount];
        }

        return $summary;
    }

    /** @return array{ok: false, status: int, error: string, message: string} */
    private function fail(int $status, string $error, string $message): array
    {
        return ['ok' => false, 'status' => $status, 'error' => $error, 'message' => $message];
    }
}
