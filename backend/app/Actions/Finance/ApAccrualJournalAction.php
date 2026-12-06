<?php

declare(strict_types=1);

namespace App\Actions\Finance;

use App\Models\JournalEntry;
use App\Models\SupplierBill;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use Illuminate\Support\Facades\DB;

/**
 * Posts and reverses 3-Way Match AP accrual journals (2105/6102 + 1150 -> 2101).
 */
final class ApAccrualJournalAction
{
    public function __construct(
        private readonly LedgerPostingService $ledger,
    ) {}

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

    /**
     * Posts an exact append-only reversing GL journal for the latest unreversed AP_BILL_VERIFY accrual
     * when a verified Supplier Bill is REJECTED (CANCELLED) or returned via REQUEST_CHANGES (DRAFT).
     */
    public function reverseAccrualJournal(
        string $tenantId,
        string $branchId,
        string $actorId,
        SupplierBill $bill,
        string $reason,
    ): ?JournalEntry {
        DB::statement(
            "SELECT pg_advisory_xact_lock(('x' || substr(md5(?), 1, 15))::bit(60)::bigint)",
            ["ap_bill_accrual_reversal:{$bill->id}"],
        );

        $accrual = JournalEntry::query()
            ->with('lines')
            ->where('tenant_id', $tenantId)
            ->where('branch_id', $branchId)
            ->where('source_type', 'AP_BILL_VERIFY')
            ->where('source_id', $bill->id)
            ->whereNotExists(static function ($query) use ($tenantId): void {
                $query->select(DB::raw(1))
                    ->from('journal_entries as rev')
                    ->where('rev.tenant_id', $tenantId)
                    ->whereColumn('rev.reversal_of_journal_id', 'journal_entries.id');
            })
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->first();

        if (! $accrual instanceof JournalEntry || $accrual->lines->isEmpty()) {
            return null;
        }

        $reversedLines = $accrual->lines->map(static fn ($line): array => [
            'coa_id' => $line->coa_id,
            'debit' => (float) $line->credit,
            'credit' => (float) $line->debit,
            'memo' => "Reversal of {$accrual->journal_number}: ".($line->memo ?? ''),
        ])->all();

        return $this->ledger->post(
            tenantId: $tenantId,
            branchId: $branchId,
            actorId: $actorId,
            sourceType: 'REVERSAL',
            sourceId: $accrual->id,
            description: sprintf('Reversal of %s (%s: %s)', $accrual->journal_number, $bill->bill_number, $reason),
            lines: $reversedLines,
            reversalOfJournalId: $accrual->id,
        );
    }
}
