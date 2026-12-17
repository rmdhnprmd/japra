<?php

declare(strict_types=1);

namespace App\Actions\Purchasing;

use App\Models\Branch;
use App\Models\ChartOfAccount;
use App\Models\GoodsReceivedNote;
use App\Models\LandedCostVoucher;
use App\Models\LandedCostVoucherGrn;
use App\Models\SupplierBill;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Finance\TransactionCurrencyResolver;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\DocumentNumberGenerator;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Manages Landed Cost Voucher drafts (linking >= 1 POSTED GRN, multi-currency & analytic dimensions).
 */
final class ManageLandedCostAction
{
    public const ALLOCATION_METHODS = ['BY_VALUE', 'BY_QTY', 'BY_WEIGHT', 'EQUAL'];

    public function __construct(
        private readonly DocumentNumberGenerator $numberGenerator,
        private readonly TransactionCurrencyResolver $currencyResolver,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, voucher: LandedCostVoucher}|array{ok: false, status: int, error: string, message: string}
     */
    public function create(Tenant $tenant, Branch $branch, User $actor, array $data, ?string $ipAddress = null): array
    {
        $grnIds = array_values(array_unique(array_filter(array_map(
            static fn ($id): string => trim((string) $id),
            is_array($data['grn_ids'] ?? null) ? $data['grn_ids'] : [],
        ))));

        if ($grnIds === []) {
            return $this->error(Response::HTTP_UNPROCESSABLE_ENTITY, 'GRN_REQUIRED', 'At least one POSTED GRN must be linked to a Landed Cost Voucher.');
        }

        $method = strtoupper(trim((string) ($data['allocation_method'] ?? 'BY_VALUE')));
        if (! in_array($method, self::ALLOCATION_METHODS, true)) {
            return $this->error(Response::HTTP_UNPROCESSABLE_ENTITY, 'INVALID_ALLOCATION_METHOD', 'Allocation method must be BY_VALUE, BY_QTY, BY_WEIGHT, or EQUAL.');
        }

        $components = is_array($data['cost_components'] ?? null) ? $data['cost_components'] : [];
        $foreignTotal = 0.0;
        $normalizedComponents = [];
        if ($components !== []) {
            foreach ($components as $comp) {
                $amt = round((float) ($comp['amount'] ?? 0), 4);
                if ($amt <= 0.0) {
                    continue;
                }
                $foreignTotal = round($foreignTotal + $amt, 4);
                $normalizedComponents[] = [
                    'type' => strtoupper(trim((string) ($comp['type'] ?? 'OTHER'))),
                    'description' => trim((string) ($comp['description'] ?? 'Landed cost component')),
                    'amount' => $amt,
                ];
            }
        } else {
            $foreignTotal = round((float) ($data['total_cost'] ?? 0), 4);
            if ($foreignTotal > 0.0) {
                $normalizedComponents[] = [
                    'type' => 'FREIGHT',
                    'description' => 'Freight & Landed Cost',
                    'amount' => $foreignTotal,
                ];
            }
        }

        if ($foreignTotal <= 0.0) {
            return $this->error(Response::HTTP_UNPROCESSABLE_ENTITY, 'INVALID_LANDED_COST_AMOUNT', 'Total landed cost must be greater than zero.');
        }

        $voucherDate = isset($data['voucher_date']) && trim((string) $data['voucher_date']) !== ''
            ? Carbon::parse((string) $data['voucher_date'])->toDateString()
            : now()->toDateString();

        return DB::transaction(function () use (
            $tenant,
            $branch,
            $actor,
            $data,
            $grnIds,
            $method,
            $foreignTotal,
            $normalizedComponents,
            $voucherDate,
            $ipAddress,
        ): array {
            $grns = GoodsReceivedNote::query()
                ->with('lines')
                ->where('tenant_id', $tenant->id)
                ->where('branch_id', $branch->id)
                ->whereIn('id', $grnIds)
                ->get();

            if ($grns->count() !== count($grnIds)) {
                return $this->error(Response::HTTP_UNPROCESSABLE_ENTITY, 'INVALID_GRN_SELECTION', 'All linked GRNs must exist in the selected branch.');
            }

            $hasEligibleLine = false;
            foreach ($grns as $grn) {
                if ($grn->status !== 'POSTED') {
                    return $this->error(Response::HTTP_UNPROCESSABLE_ENTITY, 'GRN_NOT_POSTED', "GRN {$grn->grn_number} must be POSTED (current: {$grn->status}).");
                }
                if ($grn->lines->some(static fn ($l): bool => (float) $l->received_qty > 0.0001)) {
                    $hasEligibleLine = true;
                }
            }

            if (! $hasEligibleLine) {
                return $this->error(Response::HTTP_UNPROCESSABLE_ENTITY, 'GRN_NO_GOOD_LINES', 'Linked GRNs must contain at least one received good line.');
            }

            $supplierBillId = isset($data['supplier_bill_id']) && trim((string) $data['supplier_bill_id']) !== ''
                ? trim((string) $data['supplier_bill_id'])
                : null;
            if ($supplierBillId !== null) {
                $billExists = SupplierBill::query()
                    ->where('tenant_id', $tenant->id)
                    ->where('branch_id', $branch->id)
                    ->whereKey($supplierBillId)
                    ->exists();
                if (! $billExists) {
                    return $this->error(Response::HTTP_UNPROCESSABLE_ENTITY, 'INVALID_SUPPLIER_BILL', 'Linked supplier bill was not found in this branch.');
                }
            }

            $expenseCoaId = isset($data['expense_coa_id']) && trim((string) $data['expense_coa_id']) !== ''
                ? trim((string) $data['expense_coa_id'])
                : null;
            if ($expenseCoaId !== null) {
                $coaExists = ChartOfAccount::query()
                    ->where('tenant_id', $tenant->id)
                    ->whereKey($expenseCoaId)
                    ->exists();
                if (! $coaExists) {
                    return $this->error(Response::HTTP_UNPROCESSABLE_ENTITY, 'INVALID_COA', 'Selected expense/clearing COA was not found.');
                }
            }

            $requestedCurrency = isset($data['currency_code']) && trim((string) $data['currency_code']) !== ''
                ? strtoupper(trim((string) $data['currency_code']))
                : 'IDR';
            $resolvedCurrency = $this->currencyResolver->resolve(
                tenantId: $tenant->id,
                currencyCode: $requestedCurrency,
                transactionDate: $voucherDate,
                overrideRate: isset($data['exchange_rate']) ? (float) $data['exchange_rate'] : null,
            );
            if (! $resolvedCurrency['ok']) {
                return $resolvedCurrency;
            }

            $currencyCode = $resolvedCurrency['currency_code'];
            $rate = $resolvedCurrency['exchange_rate'];
            $baseTotal = round($foreignTotal * $rate, 4);

            $voucher = LandedCostVoucher::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'branch_id' => $branch->id,
                'voucher_number' => $this->numberGenerator->next($tenant->id, 'landed_cost_vouchers', 'voucher_number', 'LCV'),
                'voucher_date' => $voucherDate,
                'status' => 'DRAFT',
                'allocation_method' => $method,
                'supplier_bill_id' => $supplierBillId,
                'expense_coa_id' => $expenseCoaId,
                'currency_code' => $currencyCode,
                'exchange_rate' => number_format($rate, 6, '.', ''),
                'foreign_total_cost' => number_format($foreignTotal, 4, '.', ''),
                'total_cost' => number_format($baseTotal, 4, '.', ''),
                'cost_center_id' => isset($data['cost_center_id']) && $data['cost_center_id'] !== '' ? (string) $data['cost_center_id'] : null,
                'department_id' => isset($data['department_id']) && $data['department_id'] !== '' ? (string) $data['department_id'] : null,
                'project_id' => isset($data['project_id']) && $data['project_id'] !== '' ? (string) $data['project_id'] : null,
                'cost_components_json' => $normalizedComponents,
                'notes' => isset($data['notes']) && trim((string) $data['notes']) !== '' ? trim((string) $data['notes']) : null,
                'created_by' => $actor->id,
                'is_sample_data' => false,
            ]);

            foreach ($grnIds as $grnId) {
                LandedCostVoucherGrn::create([
                    'id' => Uuid::v7()->toRfc4122(),
                    'tenant_id' => $tenant->id,
                    'landed_cost_voucher_id' => $voucher->id,
                    'goods_received_note_id' => $grnId,
                ]);
            }

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branch->id,
                actorId: $actor->id,
                eventType: 'LANDED_COST_VOUCHER_CREATED',
                targetType: 'landed_cost_voucher',
                targetId: $voucher->id,
                auditMetadata: [
                    'voucher_number' => $voucher->voucher_number,
                    'allocation_method' => $method,
                    'total_cost' => $baseTotal,
                    'grn_count' => count($grnIds),
                ],
                ipAddress: $ipAddress,
            );

            return [
                'ok' => true,
                'voucher' => $voucher->load(['branch', 'goodsReceivedNotes.lines.product', 'allocations.product', 'expenseCoa', 'supplierBill', 'creator']),
            ];
        });
    }

    /**
     * @return array{ok: true, voucher: LandedCostVoucher}|array{ok: false, status: int, error: string, message: string}
     */
    public function cancel(Tenant $tenant, User $actor, LandedCostVoucher $voucher, ?string $ipAddress = null): array
    {
        return DB::transaction(function () use ($tenant, $actor, $voucher, $ipAddress): array {
            $locked = LandedCostVoucher::query()
                ->where('tenant_id', $tenant->id)
                ->lockForUpdate()
                ->find($voucher->id);

            if (! $locked instanceof LandedCostVoucher) {
                return $this->error(Response::HTTP_NOT_FOUND, 'LANDED_COST_NOT_FOUND', 'Landed Cost Voucher was not found.');
            }
            if ($locked->status !== 'DRAFT') {
                return $this->error(Response::HTTP_UNPROCESSABLE_ENTITY, 'LANDED_COST_NOT_CANCELLABLE', 'Only DRAFT Landed Cost Vouchers can be cancelled.');
            }

            $locked->forceFill(['status' => 'CANCELLED'])->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $locked->branch_id,
                actorId: $actor->id,
                eventType: 'LANDED_COST_VOUCHER_CANCELLED',
                targetType: 'landed_cost_voucher',
                targetId: $locked->id,
                auditMetadata: ['voucher_number' => $locked->voucher_number],
                ipAddress: $ipAddress,
            );

            return ['ok' => true, 'voucher' => $locked->fresh(['branch', 'goodsReceivedNotes', 'allocations.product', 'expenseCoa', 'supplierBill', 'creator'])];
        });
    }

    /** @return array{ok: false, status: int, error: string, message: string} */
    private function error(int $status, string $error, string $message): array
    {
        return ['ok' => false, 'status' => $status, 'error' => $error, 'message' => $message];
    }
}
