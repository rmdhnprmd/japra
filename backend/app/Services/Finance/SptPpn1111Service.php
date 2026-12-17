<?php

declare(strict_types=1);

namespace App\Services\Finance;

use App\Models\SalesInvoice;
use App\Models\SupplierBill;
use App\Models\TaxAmendmentRecord;
use App\Models\TaxPeriod;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Symfony\Component\Uid\Uuid;

/**
 * Reconciles Indonesian SPT Masa PPN 1111 (PPN Keluaran vs PPN Masukan kreditabel/non-kreditabel)
 * and integrates TaxAmendmentRecord adjustments per tax period (YYYY-MM).
 */
final class SptPpn1111Service
{
    /**
     * @return array<string, mixed>
     */
    public function previewOrCalculate(
        string $tenantId,
        ?string $branchId,
        string $periodYm,
        float $priorCompensation = 0.0,
        bool $persist = false,
        ?User $actor = null,
        ?string $notes = null,
    ): array {
        [$startDate, $endDate] = $this->periodBounds($periodYm);

        $salesInvoices = SalesInvoice::query()
            ->with(['customer:id,code,name,tax_id_npwp', 'lines'])
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null, static fn ($q) => $q->where('branch_id', $branchId))
            ->whereNotIn('status', ['DRAFT', 'VOIDED'])
            ->whereBetween(DB::raw('DATE(created_at)'), [$startDate, $endDate])
            ->orderBy('created_at')
            ->get();

        $outputItems = [];
        $outputDpp = 0.0;
        $outputTax = 0.0;

        foreach ($salesInvoices as $inv) {
            $rate = max(0.000001, (float) ($inv->exchange_rate ?? 1.0));
            $invDpp = 0.0;
            $invTax = 0.0;

            foreach ($inv->lines as $line) {
                $lineDpp = round((float) $line->qty * (float) $line->unit_price * $rate, 4);
                $lineTotalIdr = round((float) $line->line_total * $rate, 4);
                $lineTax = max(0.0, round($lineTotalIdr - $lineDpp, 4));
                $invDpp += $lineDpp;
                $invTax += $lineTax;
            }

            if ($invTax < 0.0001 && $invDpp < 0.0001) {
                continue;
            }

            $outputDpp += $invDpp;
            $outputTax += $invTax;

            $outputItems[] = [
                'source' => 'SALES_INVOICE',
                'document_id' => $inv->id,
                'document_number' => $inv->invoice_number,
                'tax_invoice_no' => $inv->tax_invoice_no,
                'nsfp_allocation_id' => $inv->nsfp_allocation_id,
                'tax_transaction_code' => $inv->tax_transaction_code ?: '01',
                'document_date' => $inv->tax_invoice_date?->toDateString() ?? $inv->created_at?->toDateString() ?? $startDate,
                'counterparty_name' => $inv->customer?->name ?? 'Customer',
                'counterparty_npwp' => $inv->customer?->tax_id_npwp,
                'dpp_amount' => round($invDpp, 2),
                'ppn_amount' => round($invTax, 2),
            ];
        }

        $posOrders = DB::table('pos_orders')
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null, static fn ($q) => $q->where('branch_id', $branchId))
            ->whereIn('status', ['PAID', 'COMMITTED'])
            ->whereBetween('posting_date', [$startDate, $endDate])
            ->where('tax_amount', '>', 0)
            ->orderBy('posting_date')
            ->get([
                'id',
                'receipt_number',
                'posting_date',
                'subtotal_amount',
                'discount_amount',
                'tax_amount',
                'total_amount',
            ]);

        foreach ($posOrders as $pos) {
            $posTax = round((float) $pos->tax_amount, 4);
            $posDpp = max(0.0, round((float) $pos->subtotal_amount - (float) $pos->discount_amount, 4));
            $outputDpp += $posDpp;
            $outputTax += $posTax;

            $outputItems[] = [
                'source' => 'POS_ORDER',
                'document_id' => (string) $pos->id,
                'document_number' => (string) $pos->receipt_number,
                'tax_invoice_no' => null,
                'document_date' => substr((string) $pos->posting_date, 0, 10),
                'counterparty_name' => 'Retail POS Customer (Digunggung)',
                'counterparty_npwp' => null,
                'dpp_amount' => round($posDpp, 2),
                'ppn_amount' => round($posTax, 2),
            ];
        }

        $supplierBills = SupplierBill::query()
            ->with(['supplier:id,code,name,tax_id_npwp', 'lines'])
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null, static fn ($q) => $q->where('branch_id', $branchId))
            ->whereIn('status', ['VERIFIED', 'APPROVED', 'PARTIALLY_PAID', 'PAID'])
            ->whereBetween(DB::raw('DATE(created_at)'), [$startDate, $endDate])
            ->orderBy('created_at')
            ->get();

        $inputItems = [];
        $inputCreditableDpp = 0.0;
        $inputCreditableTax = 0.0;
        $inputNonCreditableTax = 0.0;

        foreach ($supplierBills as $bill) {
            $rate = max(0.000001, (float) ($bill->exchange_rate ?? 1.0));
            $billDpp = 0.0;
            $billTax = 0.0;

            foreach ($bill->lines as $line) {
                $lineDpp = round((float) $line->qty * (float) $line->unit_price * $rate, 4);
                $lineTotalIdr = round((float) $line->line_total * $rate, 4);
                $lineTax = max(0.0, round($lineTotalIdr - $lineDpp, 4));
                $billDpp += $lineDpp;
                $billTax += $lineTax;
            }

            if ($billTax < 0.0001) {
                continue;
            }

            $isCreditable = (bool) ($bill->is_vat_creditable ?? true);
            if ($isCreditable) {
                $inputCreditableDpp += $billDpp;
                $inputCreditableTax += $billTax;
            } else {
                $inputNonCreditableTax += $billTax;
            }

            $inputItems[] = [
                'source' => 'SUPPLIER_BILL',
                'document_id' => $bill->id,
                'document_number' => $bill->bill_number,
                'tax_invoice_no' => $bill->tax_invoice_no,
                'document_date' => $bill->created_at?->toDateString() ?? $startDate,
                'counterparty_name' => $bill->supplier?->name ?? 'Supplier',
                'counterparty_npwp' => $bill->supplier?->tax_id_npwp,
                'is_vat_creditable' => $isCreditable,
                'dpp_amount' => round($billDpp, 2),
                'ppn_amount' => round($billTax, 2),
            ];
        }

        $amendments = TaxAmendmentRecord::query()
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null, static fn ($q) => $q->where('branch_id', $branchId))
            ->where(static function ($q) use ($periodYm): void {
                $q->where('original_period_ym', $periodYm)
                    ->orWhere('amended_period_ym', $periodYm);
            })
            ->where('tax_type', 'PPN')
            ->get();

        $amendmentTaxDelta = round((float) $amendments->sum('tax_amount'), 4);

        $outputDpp = round($outputDpp, 4);
        $outputTax = round($outputTax, 4);
        $nsfpAllocatedCount = count(array_filter(
            $outputItems,
            static fn (array $item): bool => $item['source'] === 'SALES_INVOICE' && ! empty($item['tax_invoice_no']),
        ));
        $nsfpMissingCount = count(array_filter(
            $outputItems,
            static fn (array $item): bool => $item['source'] === 'SALES_INVOICE' && empty($item['tax_invoice_no']),
        ));
        $inputCreditableDpp = round($inputCreditableDpp, 4);
        $inputCreditableTax = round($inputCreditableTax, 4);
        $inputNonCreditableTax = round($inputNonCreditableTax, 4);
        $priorComp = max(0.0, round($priorCompensation, 4));

        // Net PPN = Output VAT - Creditable Input VAT - Prior Compensation (+ any PPN amendment delta)
        $netVatPayable = round($outputTax - $inputCreditableTax - $priorComp + $amendmentTaxDelta, 4);
        $carryForward = $netVatPayable < 0.0 ? round(abs($netVatPayable), 4) : 0.0;
        $position = $netVatPayable > 0.0001
            ? 'KURANG_BAYAR'
            : ($netVatPayable < -0.0001 ? 'LEBIH_BAYAR' : 'NIHIL');

        $periodRecord = null;
        if ($persist) {
            $existing = TaxPeriod::query()
                ->where('tenant_id', $tenantId)
                ->when(
                    $branchId !== null,
                    static fn ($q) => $q->where('branch_id', $branchId),
                    static fn ($q) => $q->whereNull('branch_id'),
                )
                ->where('period_ym', $periodYm)
                ->where('tax_type', 'PPN_1111')
                ->first();

            $payload = [
                'vat_output_dpp' => number_format($outputDpp, 4, '.', ''),
                'vat_output_tax' => number_format($outputTax, 4, '.', ''),
                'vat_input_creditable_dpp' => number_format($inputCreditableDpp, 4, '.', ''),
                'vat_input_creditable_tax' => number_format($inputCreditableTax, 4, '.', ''),
                'vat_input_non_creditable_tax' => number_format($inputNonCreditableTax, 4, '.', ''),
                'prior_period_compensation' => number_format($priorComp, 4, '.', ''),
                'net_vat_payable' => number_format($netVatPayable, 4, '.', ''),
                'carry_forward_amount' => number_format($carryForward, 4, '.', ''),
                'status' => $existing?->status === 'SUBMITTED' ? 'AMENDED' : 'CALCULATED',
                'notes' => $notes ?? $existing?->notes,
                'metadata_json' => [
                    'position' => $position,
                    'output_count' => count($outputItems),
                    'input_count' => count($inputItems),
                    'amendment_count' => $amendments->count(),
                    'amendment_tax_delta' => $amendmentTaxDelta,
                ],
            ];

            if ($existing instanceof TaxPeriod) {
                $existing->forceFill($payload)->save();
                $periodRecord = $existing->fresh(['branch:id,code,name', 'submitter:id,full_name']);
            } else {
                $periodRecord = TaxPeriod::create(array_merge($payload, [
                    'id' => Uuid::v7()->toRfc4122(),
                    'tenant_id' => $tenantId,
                    'branch_id' => $branchId,
                    'period_ym' => $periodYm,
                    'tax_type' => 'PPN_1111',
                    'created_by' => $actor?->id,
                ]))->load(['branch:id,code,name', 'submitter:id,full_name']);
            }
        }

        return [
            'period_ym' => $periodYm,
            'branch_id' => $branchId,
            'position' => $position,
            'summary' => [
                'vat_output_dpp' => round($outputDpp, 2),
                'vat_output_tax' => round($outputTax, 2),
                'vat_input_creditable_dpp' => round($inputCreditableDpp, 2),
                'vat_input_creditable_tax' => round($inputCreditableTax, 2),
                'vat_input_non_creditable_tax' => round($inputNonCreditableTax, 2),
                'prior_period_compensation' => round($priorComp, 2),
                'amendment_count' => $amendments->count(),
                'amendment_tax_delta' => round($amendmentTaxDelta, 2),
                'net_vat_payable' => round($netVatPayable, 2),
                'carry_forward_amount' => round($carryForward, 2),
                'nsfp_allocated_count' => $nsfpAllocatedCount,
                'nsfp_missing_count' => $nsfpMissingCount,
            ],
            'output_items' => $outputItems,
            'input_items' => $inputItems,
            'tax_period' => $periodRecord ? $this->formatTaxPeriod($periodRecord) : null,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function formatTaxPeriod(TaxPeriod $p): array
    {
        return [
            'id' => $p->id,
            'branch_id' => $p->branch_id,
            'branch_name' => $p->branch?->name ?? 'All Branches',
            'period_ym' => $p->period_ym,
            'tax_type' => $p->tax_type,
            'status' => $p->status,
            'vat_output_dpp' => (float) $p->vat_output_dpp,
            'vat_output_tax' => (float) $p->vat_output_tax,
            'vat_input_creditable_dpp' => (float) $p->vat_input_creditable_dpp,
            'vat_input_creditable_tax' => (float) $p->vat_input_creditable_tax,
            'vat_input_non_creditable_tax' => (float) $p->vat_input_non_creditable_tax,
            'prior_period_compensation' => (float) $p->prior_period_compensation,
            'net_vat_payable' => (float) $p->net_vat_payable,
            'carry_forward_amount' => (float) $p->carry_forward_amount,
            'bpe_number' => $p->bpe_number,
            'ntpn_number' => $p->ntpn_number,
            'submitted_by_name' => $p->submitter?->full_name,
            'submitted_at' => $p->submitted_at?->toIso8601String(),
            'notes' => $p->notes,
            'metadata_json' => $p->metadata_json,
        ];
    }

    /**
     * @return array{0: string, 1: string}
     */
    private function periodBounds(string $periodYm): array
    {
        $start = CarbonImmutable::createFromFormat('Y-m', $periodYm)->startOfMonth();

        return [$start->toDateString(), $start->endOfMonth()->toDateString()];
    }
}
