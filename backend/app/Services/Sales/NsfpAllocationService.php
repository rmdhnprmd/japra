<?php

declare(strict_types=1);

namespace App\Services\Sales;

use App\Models\NsfpAllocation;

/**
 * Sequential anti-duplicate NSFP (Nomor Seri Faktur Pajak) allocator using pessimistic row locking.
 */
final class NsfpAllocationService
{
    public function hasAvailablePool(string $tenantId, ?string $branchId = null): bool
    {
        return NsfpAllocation::query()
            ->where('tenant_id', $tenantId)
            ->where('status', 'ACTIVE')
            ->whereColumn('next_number', '<=', 'end_number')
            ->when($branchId !== null, static function ($q) use ($branchId): void {
                $q->where(static fn ($sub) => $sub->where('branch_id', $branchId)->orWhereNull('branch_id'));
            })
            ->exists();
    }

    /**
     * Atomically claims the next sequential NSFP from the active pool (must run inside DB::transaction).
     *
     * @return ?array{allocation_id: string, tax_invoice_no: string, transaction_code: string}
     */
    public function allocateNext(
        string $tenantId,
        ?string $branchId = null,
        ?string $preferredAllocationId = null,
        ?string $overrideTransactionCode = null,
    ): ?array {
        $query = NsfpAllocation::query()
            ->where('tenant_id', $tenantId)
            ->where('status', 'ACTIVE')
            ->whereColumn('next_number', '<=', 'end_number');

        if ($preferredAllocationId !== null && trim($preferredAllocationId) !== '') {
            $query->where('id', trim($preferredAllocationId));
        } else {
            $query->when($branchId !== null, static function ($q) use ($branchId): void {
                $q->where(static fn ($sub) => $sub->where('branch_id', $branchId)->orWhereNull('branch_id'));
            });
            $query->orderByRaw('CASE WHEN branch_id IS NOT NULL THEN 0 ELSE 1 END');
        }

        /** @var ?NsfpAllocation $pool */
        $pool = $query
            ->orderBy('fiscal_year')
            ->orderBy('created_at')
            ->lockForUpdate()
            ->first();

        if (! $pool instanceof NsfpAllocation) {
            return null;
        }

        $seq = (int) $pool->next_number;
        $padLen = max(4, min(16, (int) $pool->zero_pad_length));
        $formattedSeq = str_pad((string) $seq, $padLen, '0', STR_PAD_LEFT);
        $taxInvoiceNo = trim((string) $pool->prefix).$formattedSeq;

        $nextSeq = $seq + 1;
        $nextStatus = $nextSeq > (int) $pool->end_number ? 'EXHAUSTED' : 'ACTIVE';
        $pool->forceFill([
            'next_number' => $nextSeq,
            'status' => $nextStatus,
        ])->save();

        $txCode = $overrideTransactionCode && trim($overrideTransactionCode) !== ''
            ? trim($overrideTransactionCode)
            : substr((string) $pool->transaction_code, 0, 2);

        return [
            'allocation_id' => $pool->id,
            'tax_invoice_no' => $taxInvoiceNo,
            'transaction_code' => $txCode !== '' ? $txCode : '01',
        ];
    }
}
