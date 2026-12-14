<?php

declare(strict_types=1);

namespace App\Services\Purchasing;

use App\Models\ApCreditApplication;
use App\Models\ApPayment;
use App\Models\DebitNote;
use App\Models\SupplierBill;
use Illuminate\Support\Facades\DB;

/**
 * Computes and consumes per-supplier, per-branch Supplier Overpayment / Credit Receivable (COA 1125)
 * across AP payment deposits/overpayments and posted Debit Note surpluses in FIFO order.
 */
final class SupplierCreditPoolService
{
    /**
     * @param  list<string>  $supplierIds
     * @return array<string, array{gross_credit: float, available_credit: float}>
     */
    public function creditBalanceMap(string $tenantId, array $supplierIds, ?string $branchId = null): array
    {
        $ids = array_values(array_unique(array_filter(
            $supplierIds,
            static fn (mixed $id): bool => is_string($id) && trim($id) !== '',
        )));

        if ($ids === []) {
            return [];
        }

        $paymentCredits = DB::table('ap_payments')
            ->where('tenant_id', $tenantId)
            ->whereIn('supplier_id', $ids)
            ->where('status', 'POSTED')
            ->where('unallocated_amount', '>', 0)
            ->when($branchId !== null, static fn ($q) => $q->where('branch_id', $branchId))
            ->selectRaw('supplier_id, COALESCE(SUM(unallocated_amount), 0) as total_credit')
            ->groupBy('supplier_id')
            ->pluck('total_credit', 'supplier_id');

        $dnCredits = DB::table('debit_notes')
            ->where('tenant_id', $tenantId)
            ->whereIn('supplier_id', $ids)
            ->where('status', 'POSTED')
            ->where('supplier_credit_remaining', '>', 0)
            ->when($branchId !== null, static fn ($q) => $q->where('branch_id', $branchId))
            ->selectRaw('supplier_id, COALESCE(SUM(supplier_credit_remaining), 0) as total_credit')
            ->groupBy('supplier_id')
            ->pluck('total_credit', 'supplier_id');

        $map = [];
        foreach ($ids as $id) {
            $total = round((float) ($paymentCredits[$id] ?? 0) + (float) ($dnCredits[$id] ?? 0), 4);
            $map[$id] = [
                'gross_credit' => $total,
                'available_credit' => $total,
            ];
        }

        return $map;
    }

    /**
     * @return array{gross_credit: float, available_credit: float}
     */
    public function creditBalanceForSupplier(string $tenantId, string $supplierId, ?string $branchId = null): array
    {
        return $this->creditBalanceMap($tenantId, [$supplierId], $branchId)[$supplierId] ?? [
            'gross_credit' => 0.0,
            'available_credit' => 0.0,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function creditSummaryForSupplier(string $tenantId, string $supplierId, ?string $branchId = null): array
    {
        $balances = $this->creditBalanceForSupplier($tenantId, $supplierId, $branchId);
        $sources = $this->collectSources($tenantId, $supplierId, $branchId);

        $applications = ApCreditApplication::query()
            ->with(['supplierBill:id,bill_number', 'branch:id,name', 'applier:id,full_name'])
            ->where('tenant_id', $tenantId)
            ->where('supplier_id', $supplierId)
            ->when($branchId !== null, static fn ($q) => $q->where('branch_id', $branchId))
            ->orderByDesc('applied_at')
            ->orderByDesc('created_at')
            ->limit(30)
            ->get();

        $appPayIds = $applications->where('source_type', 'AP_PAYMENT')->pluck('source_id')->unique()->values()->all();
        $appDnIds = $applications->where('source_type', 'DEBIT_NOTE')->pluck('source_id')->unique()->values()->all();
        $payMap = $appPayIds === [] ? [] : ApPayment::query()->where('tenant_id', $tenantId)->whereIn('id', $appPayIds)->pluck('payment_number', 'id')->all();
        $dnMap = $appDnIds === [] ? [] : DebitNote::query()->where('tenant_id', $tenantId)->whereIn('id', $appDnIds)->pluck('dn_number', 'id')->all();

        $openBills = SupplierBill::query()
            ->with(['branch:id,name', 'purchaseOrder:id,po_number'])
            ->where('tenant_id', $tenantId)
            ->where('supplier_id', $supplierId)
            ->whereIn('status', ['APPROVED', 'PARTIALLY_PAID'])
            ->when($branchId !== null, static fn ($q) => $q->where('branch_id', $branchId))
            ->orderByRaw('due_date ASC NULLS LAST')
            ->orderBy('created_at')
            ->get()
            ->filter(static fn (SupplierBill $bill): bool => round((float) $bill->total_amount - (float) $bill->paid_amount - (float) $bill->debited_amount, 4) > 0.0001)
            ->values();

        return [
            'gross_credit_balance' => $balances['gross_credit'],
            'available_credit_balance' => $balances['available_credit'],
            'sources' => array_map(static function (array $row): array {
                unset($row['created_at']);

                return $row;
            }, $sources),
            'applications' => $applications->map(static fn (ApCreditApplication $app): array => [
                'id' => $app->id,
                'application_number' => $app->application_number,
                'supplier_bill_id' => $app->supplier_bill_id,
                'bill_number' => $app->supplierBill?->bill_number ?? '—',
                'branch_id' => $app->branch_id,
                'branch_name' => $app->branch?->name,
                'source_type' => $app->source_type,
                'source_id' => $app->source_id,
                'source_number' => $app->source_type === 'AP_PAYMENT'
                    ? ($payMap[$app->source_id] ?? 'APY')
                    : ($dnMap[$app->source_id] ?? 'DN'),
                'applied_amount' => (float) $app->applied_amount,
                'application_date' => $app->application_date?->toDateString(),
                'applied_by_name' => $app->applier?->full_name,
                'applied_at' => $app->applied_at?->toIso8601String(),
                'journal_entry_id' => $app->journal_entry_id,
                'notes' => $app->notes,
            ])->values()->all(),
            'open_bills' => $openBills->map(static fn (SupplierBill $bill): array => [
                'id' => $bill->id,
                'bill_number' => $bill->bill_number,
                'po_number' => $bill->purchaseOrder?->po_number,
                'status' => $bill->status,
                'branch_id' => $bill->branch_id,
                'branch_name' => $bill->branch?->name,
                'total_amount' => (float) $bill->total_amount,
                'remaining_balance' => max(0.0, round((float) $bill->total_amount - (float) $bill->paid_amount - (float) $bill->debited_amount, 4)),
                'due_date' => $bill->due_date?->toDateString(),
            ])->values()->all(),
        ];
    }

    /**
     * Atomically locks and consumes supplier 1125 credit within a single branch in FIFO order.
     * Caller MUST already hold a transaction and lockForUpdate on the supplier row.
     *
     * @return array{ok: true, slices: list<array{source_type: 'AP_PAYMENT'|'DEBIT_NOTE', source_id: string, source_number: string, amount: float}>}|array{ok: false, error: string, message: string}
     */
    public function consumeBranchCreditFifo(string $tenantId, string $branchId, string $supplierId, float $amount): array
    {
        $target = round($amount, 4);
        if ($target <= 0.0) {
            return ['ok' => false, 'error' => 'INVALID_CREDIT_AMOUNT', 'message' => 'Credit consumption amount must be greater than 0.'];
        }

        $payments = ApPayment::query()
            ->where('tenant_id', $tenantId)
            ->where('branch_id', $branchId)
            ->where('supplier_id', $supplierId)
            ->where('status', 'POSTED')
            ->where('unallocated_amount', '>', 0)
            ->orderBy('payment_date')
            ->orderBy('created_at')
            ->lockForUpdate()
            ->get();

        $debitNotes = DebitNote::query()
            ->where('tenant_id', $tenantId)
            ->where('branch_id', $branchId)
            ->where('supplier_id', $supplierId)
            ->where('status', 'POSTED')
            ->where('supplier_credit_remaining', '>', 0)
            ->orderBy('posted_at')
            ->orderBy('created_at')
            ->lockForUpdate()
            ->get();

        $available = round((float) $payments->sum('unallocated_amount') + (float) $debitNotes->sum('supplier_credit_remaining'), 4);
        if ($target > ($available + 0.0001)) {
            return [
                'ok' => false,
                'error' => 'INSUFFICIENT_SUPPLIER_CREDIT',
                'message' => sprintf('Requested amount (Rp %s) exceeds available supplier credit (1125) in this branch (Rp %s).', number_format($target, 0, ',', '.'), number_format($available, 0, ',', '.')),
            ];
        }

        $queue = [];
        foreach ($payments as $pay) {
            $queue[] = ['type' => 'AP_PAYMENT', 'model' => $pay, 'number' => $pay->payment_number, 'sort_date' => $pay->payment_date?->toDateString() ?? $pay->created_at?->toDateString() ?? '9999-12-31', 'sort_created_at' => $pay->created_at?->toIso8601String() ?? '', 'remaining' => round((float) $pay->unallocated_amount, 4)];
        }
        foreach ($debitNotes as $dn) {
            $queue[] = ['type' => 'DEBIT_NOTE', 'model' => $dn, 'number' => $dn->dn_number, 'sort_date' => $dn->posted_at?->toDateString() ?? $dn->created_at?->toDateString() ?? '9999-12-31', 'sort_created_at' => $dn->posted_at?->toIso8601String() ?? $dn->created_at?->toIso8601String() ?? '', 'remaining' => round((float) $dn->supplier_credit_remaining, 4)];
        }
        usort($queue, static fn (array $a, array $b): int => strcmp($a['sort_date'], $b['sort_date']) ?: strcmp($a['sort_created_at'], $b['sort_created_at']));

        $need = $target;
        $slices = [];
        foreach ($queue as $entry) {
            if ($need <= 0.0001) {
                break;
            }
            $take = round(min($need, $entry['remaining']), 4);
            if ($take <= 0.0) {
                continue;
            }
            if ($entry['type'] === 'AP_PAYMENT') {
                /** @var ApPayment $pay */
                $pay = $entry['model'];
                $pay->forceFill([
                    'allocated_amount' => number_format(round((float) $pay->allocated_amount + $take, 4), 4, '.', ''),
                    'unallocated_amount' => number_format(max(0.0, round((float) $pay->unallocated_amount - $take, 4)), 4, '.', ''),
                ])->save();
            } else {
                /** @var DebitNote $dn */
                $dn = $entry['model'];
                $dn->forceFill(['supplier_credit_remaining' => number_format(max(0.0, round((float) $dn->supplier_credit_remaining - $take, 4)), 4, '.', '')])->save();
            }
            $slices[] = ['source_type' => $entry['type'], 'source_id' => $entry['model']->id, 'source_number' => $entry['number'], 'amount' => $take];
            $need = round($need - $take, 4);
        }

        return ['ok' => true, 'slices' => $slices];
    }

    /** @return list<array<string, mixed>> */
    private function collectSources(string $tenantId, string $supplierId, ?string $branchId): array
    {
        $paySources = ApPayment::query()->with(['branch:id,name', 'purchaseOrder:id,po_number'])
            ->where('tenant_id', $tenantId)->where('supplier_id', $supplierId)->where('status', 'POSTED')->where('unallocated_amount', '>', 0)
            ->when($branchId !== null, static fn ($q) => $q->where('branch_id', $branchId))
            ->orderBy('payment_date')->orderBy('created_at')->get();

        $dnSources = DebitNote::query()->with('branch:id,name')
            ->where('tenant_id', $tenantId)->where('supplier_id', $supplierId)->where('status', 'POSTED')->where('supplier_credit_remaining', '>', 0)
            ->when($branchId !== null, static fn ($q) => $q->where('branch_id', $branchId))
            ->orderBy('posted_at')->orderBy('created_at')->get();

        $sources = [];
        foreach ($paySources as $pay) {
            $sources[] = ['source_type' => 'AP_PAYMENT', 'source_id' => $pay->id, 'source_number' => $pay->payment_number, 'payment_type' => $pay->payment_type ?? 'BILL_PAYMENT', 'purchase_order_id' => $pay->purchase_order_id, 'po_number' => $pay->purchaseOrder?->po_number, 'branch_id' => $pay->branch_id, 'branch_name' => $pay->branch?->name, 'date' => $pay->payment_date?->toDateString() ?? $pay->created_at?->toDateString(), 'created_at' => $pay->created_at?->toIso8601String(), 'original_credit_amount' => (float) $pay->paid_amount, 'remaining_amount' => (float) $pay->unallocated_amount];
        }
        foreach ($dnSources as $dn) {
            $sources[] = ['source_type' => 'DEBIT_NOTE', 'source_id' => $dn->id, 'source_number' => $dn->dn_number, 'payment_type' => null, 'purchase_order_id' => null, 'po_number' => null, 'branch_id' => $dn->branch_id, 'branch_name' => $dn->branch?->name, 'date' => $dn->posted_at?->toDateString() ?? $dn->created_at?->toDateString(), 'created_at' => $dn->posted_at?->toIso8601String() ?? $dn->created_at?->toIso8601String(), 'original_credit_amount' => (float) $dn->supplier_credit_amount, 'remaining_amount' => (float) $dn->supplier_credit_remaining];
        }
        usort($sources, static fn (array $a, array $b): int => strcmp((string) ($a['date'] ?? ''), (string) ($b['date'] ?? '')) ?: strcmp((string) ($a['created_at'] ?? ''), (string) ($b['created_at'] ?? '')));

        return $sources;
    }
}
