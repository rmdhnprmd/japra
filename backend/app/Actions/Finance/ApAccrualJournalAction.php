<?php

declare(strict_types=1);

namespace App\Actions\Finance;

use App\Models\JournalEntry;
use App\Models\Supplier;
use App\Models\SupplierBill;
use App\Models\WithholdingTaxCertificate;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\Purchasing\WithholdingTaxResolverService;
use Illuminate\Support\Facades\DB;

/**
 * Posts and reverses 3-Way Match AP accrual journals (2105/6102 + 1150 -> 2101 + PPh Payable 2123/2124/2125).
 */
final class ApAccrualJournalAction
{
    public function __construct(
        private readonly LedgerPostingService $ledger,
        private readonly WithholdingTaxResolverService $withholdingResolver,
    ) {}

    /**
     * @param  array{is_po_linked: bool, bill_subtotal: float, bill_tax: float}  $match
     */
    public function postAccrualJournal(string $tenantId, string $branchId, string $actorId, SupplierBill $bill, array $match): void
    {
        $currencyCode = strtoupper((string) ($bill->currency_code ?: 'IDR'));
        $rate = $currencyCode === 'IDR' ? 1.0 : max(0.000001, (float) ($bill->exchange_rate ?: 1.0));

        $total = round((float) $bill->total_amount * $rate, 4);
        if ($total < 0.0001) {
            return;
        }

        $bill->loadMissing('lines');
        $subtotal = min(round((float) $match['bill_subtotal'] * $rate, 4), $total);
        $tax = round($total - $subtotal, 4);
        $defaultNonPoCode = SystemCoaCatalog::OPERATING_EXPENSE;
        $isVatCreditable = (bool) ($bill->is_vat_creditable ?? true);

        $lines = [];
        if ($bill->lines->isNotEmpty() && ! $match['is_po_linked']) {
            $debitBuckets = [];
            $taxBuckets = [];
            foreach ($bill->lines as $billLine) {
                $isCapex = (bool) ($billLine->is_asset_capex ?? false) || $billLine->line_category === 'ASSET_CAPEX';
                $coaCode = $isCapex
                    ? strtoupper(trim((string) ($billLine->capex_asset_coa_code ?: SystemCoaCatalog::FIXED_ASSET)))
                    : $defaultNonPoCode;
                $lineProj = $billLine->project_id ?: $bill->project_id;
                $lineSub = round((float) $billLine->qty * (float) $billLine->unit_price * $rate, 4);
                $lineTax = round($lineSub * (float) $billLine->tax_rate, 4);

                $key = $coaCode.'|'.($lineProj ?? '');
                if (! isset($debitBuckets[$key])) {
                    $debitBuckets[$key] = ['coa_code' => $coaCode, 'project_id' => $lineProj, 'amount' => 0.0, 'is_capex' => $isCapex];
                }
                $debitBuckets[$key]['amount'] = round($debitBuckets[$key]['amount'] + $lineSub, 4);

                if ($lineTax >= 0.0001) {
                    $taxCoa = $isVatCreditable ? SystemCoaCatalog::VAT_INPUT : $coaCode;
                    $tKey = $taxCoa.'|'.($lineProj ?? '');
                    if (! isset($taxBuckets[$tKey])) {
                        $taxBuckets[$tKey] = ['coa_code' => $taxCoa, 'project_id' => $lineProj, 'amount' => 0.0];
                    }
                    $taxBuckets[$tKey]['amount'] = round($taxBuckets[$tKey]['amount'] + $lineTax, 4);
                }
            }

            $allocatedSum = 0.0;
            foreach ($debitBuckets as $b) {
                if ($b['amount'] >= 0.0001) {
                    $allocatedSum = round($allocatedSum + $b['amount'], 4);
                    $lines[] = [
                        'coa_code' => $b['coa_code'],
                        'debit' => $b['amount'],
                        'project_id' => $b['project_id'],
                        'memo' => $b['is_capex']
                            ? "CapEx Asset recognition {$bill->bill_number} ({$currencyCode})"
                            : "AP recognition {$bill->bill_number} ({$currencyCode})",
                    ];
                }
            }
            foreach ($taxBuckets as $tb) {
                if ($tb['amount'] >= 0.0001) {
                    $allocatedSum = round($allocatedSum + $tb['amount'], 4);
                    $lines[] = [
                        'coa_code' => $tb['coa_code'],
                        'debit' => $tb['amount'],
                        'project_id' => $tb['project_id'],
                        'memo' => "VAT input {$bill->bill_number}",
                    ];
                }
            }

            // Reconcile sub-cent rounding residual so Debits match $total exactly
            $residual = round($total - $allocatedSum, 4);
            if (abs($residual) >= 0.0001 && $lines !== []) {
                $lines[0]['debit'] = round($lines[0]['debit'] + $residual, 4);
            }
        } else {
            $debitCode = $match['is_po_linked'] ? SystemCoaCatalog::GRN_CLEARING : $defaultNonPoCode;
            if ($subtotal >= 0.0001) {
                if ($bill->lines->isNotEmpty()) {
                    $poLineBuckets = [];
                    foreach ($bill->lines as $billLine) {
                        $lineProj = $billLine->project_id ?: $bill->project_id;
                        $lineSub = round((float) $billLine->qty * (float) $billLine->unit_price * $rate, 4);
                        $key = $lineProj ?? '';
                        if (! isset($poLineBuckets[$key])) {
                            $poLineBuckets[$key] = ['project_id' => $lineProj, 'amount' => 0.0];
                        }
                        $poLineBuckets[$key]['amount'] = round($poLineBuckets[$key]['amount'] + $lineSub, 4);
                    }
                    $allocatedSub = 0.0;
                    $bucketStartIdx = count($lines);
                    foreach ($poLineBuckets as $pb) {
                        if ($pb['amount'] >= 0.0001) {
                            $allocatedSub = round($allocatedSub + $pb['amount'], 4);
                            $lines[] = [
                                'coa_code' => $debitCode,
                                'debit' => $pb['amount'],
                                'project_id' => $pb['project_id'],
                                'memo' => "AP 3-Way Match {$bill->bill_number} ({$currencyCode})",
                            ];
                        }
                    }
                    $subResidual = round($subtotal - $allocatedSub, 4);
                    if (abs($subResidual) >= 0.0001 && isset($lines[$bucketStartIdx])) {
                        $lines[$bucketStartIdx]['debit'] = round($lines[$bucketStartIdx]['debit'] + $subResidual, 4);
                    }
                } else {
                    $lines[] = ['coa_code' => $debitCode, 'debit' => $subtotal, 'memo' => "AP 3-Way Match {$bill->bill_number} ({$currencyCode})"];
                }
            }
            if ($tax >= 0.0001) {
                $firstCapexCoa = $bill->lines->first(static fn ($l): bool => (bool) ($l->is_asset_capex ?? false) || $l->line_category === 'ASSET_CAPEX')?->capex_asset_coa_code;
                $vatCode = $isVatCreditable
                    ? SystemCoaCatalog::VAT_INPUT
                    : ($firstCapexCoa ? strtoupper((string) $firstCapexCoa) : ($match['is_po_linked'] ? SystemCoaCatalog::OPERATING_EXPENSE : $debitCode));
                $lines[] = ['coa_code' => $vatCode, 'debit' => $tax, 'memo' => "VAT input {$bill->bill_number}"];
            }
        }
        if ($lines === []) {
            $lines[] = ['coa_code' => SystemCoaCatalog::OPERATING_EXPENSE, 'debit' => $total, 'memo' => "AP {$bill->bill_number}"];
        }
        $pphForeign = round((float) ($bill->pph_withheld_amount ?? 0.0), 4);
        $pphBase = $pphForeign >= 0.0001 ? min(round($pphForeign * $rate, 4), $total) : 0.0;
        $netApBase = round($total - $pphBase, 4);

        if ($pphBase >= 0.0001) {
            $pphCategory = (string) ($bill->pph_tax_category ?: 'PPH_23');
            $pphCoaId = $this->withholdingResolver->payableCoaIdForMapping($bill->pph_tax_mapping_id, $tenantId);
            $pphLine = [
                'credit' => $pphBase,
                'memo' => "Withholding {$pphCategory} payable {$bill->bill_number}",
            ];
            if ($pphCoaId !== null) {
                $pphLine['coa_id'] = $pphCoaId;
            } else {
                $pphLine['coa_code'] = $this->withholdingResolver->payableCoaCodeForCategory($pphCategory);
            }
            $lines[] = $pphLine;

            if ($bill->withholding_tax_certificate_id === null) {
                $supplier = Supplier::withTrashed()->where('tenant_id', $tenantId)->find($bill->supplier_id);
                if ($supplier instanceof Supplier) {
                    $certDate = $bill->pph_certificate_date?->toDateString() ?? now()->toDateString();
                    $dppForeign = (float) ($bill->pph_dpp_amount ?? 0.0) > 0.0
                        ? (float) $bill->pph_dpp_amount
                        : (float) $match['bill_subtotal'];
                    $wtc = $this->withholdingResolver->issuePayableCertificate(
                        tenantId: $tenantId,
                        branchId: $branchId,
                        actorId: $actorId,
                        supplier: $supplier,
                        taxCategory: $pphCategory,
                        taxMappingId: $bill->pph_tax_mapping_id,
                        taxObjectCode: (string) ($bill->pph_tax_object_code ?: '24-104-01'),
                        sourceType: 'SUPPLIER_BILL',
                        sourceId: $bill->id,
                        dppBaseIdr: round($dppForeign * $rate, 4),
                        taxRate: (float) ($bill->pph_tax_rate ?? 0.0),
                        taxAmountBaseIdr: $pphBase,
                        certificateNumber: $bill->pph_certificate_number,
                        certificateDate: $certDate,
                        notes: "Auto-recorded from Supplier Bill {$bill->bill_number}",
                    );
                    $bill->forceFill([
                        'withholding_tax_certificate_id' => $wtc->id,
                        'pph_certificate_number' => $wtc->certificate_number,
                        'pph_certificate_date' => $certDate,
                    ])->save();
                }
            }
        }

        if ($netApBase >= 0.0001) {
            $lines[] = ['coa_code' => SystemCoaCatalog::AP, 'credit' => $netApBase, 'memo' => "Supplier payable {$bill->bill_number} ({$currencyCode})"];
        }

        $this->ledger->post(
            tenantId: $tenantId,
            branchId: $branchId,
            actorId: $actorId,
            sourceType: 'AP_BILL_VERIFY',
            sourceId: $bill->id,
            description: "3-Way Match AP Recognition {$bill->bill_number}",
            lines: $lines,
            currencyCode: $currencyCode,
            exchangeRate: $rate,
            defaultCostCenterId: $bill->cost_center_id,
            defaultDepartmentId: $bill->department_id,
            defaultProjectId: $bill->project_id,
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
            'cost_center_id' => $line->cost_center_id,
            'department_id' => $line->department_id,
            'project_id' => $line->project_id,
        ])->all();

        if ($bill->withholding_tax_certificate_id !== null) {
            WithholdingTaxCertificate::query()
                ->where('tenant_id', $tenantId)
                ->whereKey($bill->withholding_tax_certificate_id)
                ->update(['status' => 'VOID']);
        }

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
