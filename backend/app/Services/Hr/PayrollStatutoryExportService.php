<?php

declare(strict_types=1);

namespace App\Services\Hr;

use App\Models\Employee;
use App\Models\PayrollBatchItem;
use App\Models\PayrollStatutoryConfig;
use App\Models\Tenant;
use App\Models\User;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\CsvExportFormatter;
use App\Services\Shared\SimpleXlsxExporter;
use DOMDocument;
use Illuminate\Support\Collection;

/**
 * Generates Indonesian HR & Tax statutory filings:
 * - BPJS Ketenagakerjaan SIPP (CSV & XLSX, formula-safe)
 * - BPJS Kesehatan e-Dabu (CSV & XLSX, formula-safe)
 * - DJP Form 1721-A1 Annual Withholding Certificate (CSV, XLSX, XML)
 * - DJP Coretax e-Bupot 21 Monthly Withholding Bulk (CSV, XLSX, XML)
 */
final class PayrollStatutoryExportService
{
    public function __construct(
        private readonly BpjsCalculator $bpjsCalculator,
        private readonly Pph21TerCalculator $pph21Calculator,
        private readonly TaxVaultService $taxVault,
        private readonly CsvExportFormatter $csv,
        private readonly SimpleXlsxExporter $xlsx,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @return array{content: string, content_type: string, filename: string}
     */
    public function exportSipp(
        Tenant $tenant,
        User $actor,
        ?string $branchId,
        string $periodYm,
        string $format = 'csv',
        ?string $ipAddress = null,
    ): array {
        $items = $this->queryMonthlyItems($tenant->id, $branchId, $periodYm, $actor->isTenantAdmin());
        $config = $this->bpjsCalculator->configForTenant($tenant->id);
        $identities = $this->revealIdentities($tenant->id, $items, $actor, 'EXPORT_BPJS_SIPP', $branchId, $ipAddress);

        $headers = [
            'NO_KPJ_BPJS_TK',
            'NIK',
            'KODE_KARYAWAN',
            'NAMA_TENAGA_KERJA',
            'TGL_MASUK',
            'UPAH_POKOK_TETAP',
            'KELAS_RISIKO_JKK',
            'TARIF_JKK_PERSEN',
            'IURAN_JKK_PERUSAHAAN',
            'IURAN_JKM_PERUSAHAAN',
            'IURAN_JHT_PERUSAHAAN',
            'IURAN_JHT_KARYAWAN',
            'UPAH_JP_TERBATAS',
            'IURAN_JP_PERUSAHAAN',
            'IURAN_JP_KARYAWAN',
            'TOTAL_IURAN_BPJS_TK',
        ];

        $rows = [];
        foreach ($items as $item) {
            /** @var Employee $emp */
            $emp = $item->employee;
            $idData = $identities[$emp->tax_id_vault_ref ?? ''] ?? ['nik' => null, 'npwp' => null];
            $wageBasis = round((float) $item->base_salary + (float) ($emp->fixed_allowance_amount ?? 0), 2);
            $jpBasis = min($wageBasis, (float) $config->bpjs_jp_cap);
            $totalTk = round(
                (float) $item->bpjs_jkk_employer
                + (float) $item->bpjs_jkm_employer
                + (float) $item->bpjs_jht_employer
                + (float) $item->bpjs_jht_employee
                + (float) $item->bpjs_jp_employer
                + (float) $item->bpjs_jp_employee,
                2
            );

            $rows[] = [
                $this->csv->sanitizeCell((string) ($emp->bpjs_tk_number ?? '')),
                $this->csv->sanitizeCell((string) ($idData['nik'] ?? $emp->nik_masked ?? '')),
                $this->csv->sanitizeCell((string) $emp->employee_code),
                $this->csv->sanitizeCell((string) $emp->full_name),
                $emp->joined_at?->toDateString() ?? '',
                $this->formatNum($wageBasis, $format),
                $this->csv->sanitizeCell((string) $config->jkk_risk_class),
                $this->formatNum(round((float) $config->jkk_rate * 100, 2), $format),
                $this->formatNum((float) $item->bpjs_jkk_employer, $format),
                $this->formatNum((float) $item->bpjs_jkm_employer, $format),
                $this->formatNum((float) $item->bpjs_jht_employer, $format),
                $this->formatNum((float) $item->bpjs_jht_employee, $format),
                $this->formatNum($jpBasis, $format),
                $this->formatNum((float) $item->bpjs_jp_employer, $format),
                $this->formatNum((float) $item->bpjs_jp_employee, $format),
                $this->formatNum($totalTk, $format),
            ];
        }

        return $this->renderTabular("sipp-bpjs-tk-{$periodYm}", 'SIPP BPJS TK', $headers, $rows, $format);
    }

    /**
     * @return array{content: string, content_type: string, filename: string}
     */
    public function exportEdabu(
        Tenant $tenant,
        User $actor,
        ?string $branchId,
        string $periodYm,
        string $format = 'csv',
        ?string $ipAddress = null,
    ): array {
        $items = $this->queryMonthlyItems($tenant->id, $branchId, $periodYm, $actor->isTenantAdmin());
        $config = $this->bpjsCalculator->configForTenant($tenant->id);
        $identities = $this->revealIdentities($tenant->id, $items, $actor, 'EXPORT_BPJS_EDABU', $branchId, $ipAddress);

        $headers = [
            'NO_KARTU_BPJS_KES',
            'NIK',
            'KODE_KARYAWAN',
            'NAMA_PESERTA',
            'UPAH_POKOK_TETAP',
            'BATAS_UPAH_MAKSIMAL',
            'UPAH_DASAR_IURAN',
            'IURAN_PERUSAHAAN',
            'IURAN_KARYAWAN',
            'TOTAL_IURAN_BPJS_KES',
        ];

        $rows = [];
        foreach ($items as $item) {
            /** @var Employee $emp */
            $emp = $item->employee;
            $idData = $identities[$emp->tax_id_vault_ref ?? ''] ?? ['nik' => null, 'npwp' => null];
            $wageBasis = round((float) $item->base_salary + (float) ($emp->fixed_allowance_amount ?? 0), 2);
            $kesBasis = min($wageBasis, (float) $config->bpjs_kes_cap);
            $totalKes = round((float) $item->bpjs_kes_employer + (float) $item->bpjs_kes_employee, 2);

            $rows[] = [
                $this->csv->sanitizeCell((string) ($emp->bpjs_kes_number ?? '')),
                $this->csv->sanitizeCell((string) ($idData['nik'] ?? $emp->nik_masked ?? '')),
                $this->csv->sanitizeCell((string) $emp->employee_code),
                $this->csv->sanitizeCell((string) $emp->full_name),
                $this->formatNum($wageBasis, $format),
                $this->formatNum((float) $config->bpjs_kes_cap, $format),
                $this->formatNum($kesBasis, $format),
                $this->formatNum((float) $item->bpjs_kes_employer, $format),
                $this->formatNum((float) $item->bpjs_kes_employee, $format),
                $this->formatNum($totalKes, $format),
            ];
        }

        return $this->renderTabular("edabu-bpjs-kes-{$periodYm}", 'e-Dabu BPJS Kes', $headers, $rows, $format);
    }

    /**
     * @return array{content: string, content_type: string, filename: string}
     */
    public function exportCoretaxEbupot21(
        Tenant $tenant,
        User $actor,
        ?string $branchId,
        string $periodYm,
        string $format = 'csv',
        ?string $ipAddress = null,
    ): array {
        $items = $this->queryPeriodAllItems($tenant->id, $branchId, $periodYm, $actor->isTenantAdmin());
        $config = $this->bpjsCalculator->configForTenant($tenant->id);
        $identities = $this->revealIdentities($tenant->id, $items, $actor, 'EXPORT_CORETAX_EBUPOT21', $branchId, $ipAddress);
        [$year, $month] = explode('-', $periodYm);

        $records = [];
        foreach ($items as $idx => $item) {
            /** @var Employee $emp */
            $emp = $item->employee;
            $idData = $identities[$emp->tax_id_vault_ref ?? ''] ?? ['nik' => null, 'npwp' => null];
            $tin = $this->digitsOrZero($idData['npwp'] ?: $idData['nik'] ?: '');
            $taxableGross = (float) $item->pph21_taxable_gross > 0
                ? (float) $item->pph21_taxable_gross
                : (float) $item->gross_salary;

            $records[] = [
                'bupot_no' => sprintf('EB21-%s%s-%04d', $year, $month, $idx + 1),
                'batch_number' => (string) ($item->payrollBatch?->batch_number ?? ''),
                'run_type' => (string) ($item->payrollBatch?->run_type ?? 'MONTHLY'),
                'masa_pajak' => (int) $month,
                'tahun_pajak' => (int) $year,
                'kode_objek_pajak' => '21-100-01',
                'employee_code' => (string) $emp->employee_code,
                'employee_name' => (string) $emp->full_name,
                'nik' => $this->digitsOrZero($idData['nik'] ?: ''),
                'npwp_tin' => $tin,
                'ptkp_status' => (string) ($emp->ptkp_status ?: 'TK/0'),
                'ter_category' => (string) ($item->pph21_ter_category ?: Pph21TerCatalog::resolveCategory((string) ($emp->ptkp_status ?: 'TK/0'))),
                'ter_rate_percent' => (float) ($item->pph21_ter_rate_percent ?? 0.0),
                'taxable_gross' => round($taxableGross, 2),
                'pph21_amount' => round((float) $item->pph21_employee, 2),
                'tax_method' => (string) $item->pph21_mode,
                'calc_method' => (string) $item->pph21_calculation_method,
            ];
        }

        if (strtolower($format) === 'xml') {
            $dom = new DOMDocument('1.0', 'UTF-8');
            $dom->formatOutput = true;

            $root = $dom->createElement('CoretaxEbupot21Bulk');
            $dom->appendChild($root);
            $root->appendChild($dom->createElement('WithholderTIN', $this->digitsOrZero((string) ($config->company_npwp ?? ''))));
            $root->appendChild($dom->createElement('WithholderName', $this->xmlText($tenant->legal_name ?: $tenant->display_name)));
            $root->appendChild($dom->createElement('TaxPeriodMonth', str_pad((string) ((int) $month), 2, '0', STR_PAD_LEFT)));
            $root->appendChild($dom->createElement('TaxPeriodYear', $year));

            $list = $dom->createElement('ListOfBp21');
            $root->appendChild($list);

            foreach ($records as $rec) {
                $node = $dom->createElement('Bp21');
                $node->appendChild($dom->createElement('DocumentNumber', $this->xmlText($rec['bupot_no'])));
                $node->appendChild($dom->createElement('PayrollBatchRef', $this->xmlText($rec['batch_number'])));
                $node->appendChild($dom->createElement('RunType', $this->xmlText($rec['run_type'])));
                $node->appendChild($dom->createElement('TaxObjectCode', $rec['kode_objek_pajak']));
                $node->appendChild($dom->createElement('RecipientTIN', $rec['npwp_tin']));
                $node->appendChild($dom->createElement('RecipientNIK', $rec['nik']));
                $node->appendChild($dom->createElement('RecipientName', $this->xmlText($rec['employee_name'])));
                $node->appendChild($dom->createElement('PtkpStatus', $this->xmlText($rec['ptkp_status'])));
                $node->appendChild($dom->createElement('TerCategory', $this->xmlText($rec['ter_category'])));
                $node->appendChild($dom->createElement('TerRatePercent', number_format($rec['ter_rate_percent'], 2, '.', '')));
                $node->appendChild($dom->createElement('GrossIncome', number_format($rec['taxable_gross'], 2, '.', '')));
                $node->appendChild($dom->createElement('Pph21Withheld', number_format($rec['pph21_amount'], 2, '.', '')));
                $node->appendChild($dom->createElement('TaxMethod', $this->xmlText($rec['tax_method'])));
                $node->appendChild($dom->createElement('CalculationMethod', $this->xmlText($rec['calc_method'])));
                $list->appendChild($node);
            }

            return [
                'content' => (string) $dom->saveXML(),
                'content_type' => 'application/xml; charset=UTF-8',
                'filename' => "coretax-ebupot21-{$periodYm}.xml",
            ];
        }

        $headers = [
            'NO_BUKTI_POTONG',
            'BATCH_REF',
            'TIPE_RUN',
            'MASA_PAJAK',
            'TAHUN_PAJAK',
            'KODE_OBJEK_PAJAK',
            'NPWP_NIK_DIPOTONG',
            'NIK',
            'NAMA_PENERIMA',
            'PTKP',
            'KATEGORI_TER',
            'TARIF_TER_PERSEN',
            'PENGHASILAN_BRUTO',
            'PPH21_DIPOTONG',
            'METODE_PAJAK',
            'METODE_HITUNG',
        ];

        $rows = array_map(fn (array $rec): array => [
            $this->csv->sanitizeCell($rec['bupot_no']),
            $this->csv->sanitizeCell($rec['batch_number']),
            $this->csv->sanitizeCell($rec['run_type']),
            (string) $rec['masa_pajak'],
            (string) $rec['tahun_pajak'],
            $rec['kode_objek_pajak'],
            $rec['npwp_tin'],
            $rec['nik'],
            $this->csv->sanitizeCell($rec['employee_name']),
            $rec['ptkp_status'],
            $rec['ter_category'],
            $this->formatNum($rec['ter_rate_percent'], $format),
            $this->formatNum($rec['taxable_gross'], $format),
            $this->formatNum($rec['pph21_amount'], $format),
            $rec['tax_method'],
            $rec['calc_method'],
        ], $records);

        return $this->renderTabular("coretax-ebupot21-{$periodYm}", 'Coretax e-Bupot 21', $headers, $rows, $format);
    }

    /**
     * @return array{content: string, content_type: string, filename: string}
     */
    public function export1721A1(
        Tenant $tenant,
        User $actor,
        ?string $branchId,
        int $taxYear,
        ?string $employeeId = null,
        string $format = 'csv',
        ?string $ipAddress = null,
    ): array {
        $items = PayrollBatchItem::query()
            ->where('tenant_id', $tenant->id)
            ->with(['employee', 'payrollBatch'])
            ->when($employeeId !== null, static fn ($q) => $q->where('employee_id', $employeeId))
            ->whereHas('payrollBatch', static function ($q) use ($branchId, $taxYear, $actor): void {
                $q->where('period_year_month', 'like', sprintf('%04d-%%', $taxYear))
                    ->whereNotIn('status', ['REJECTED', 'REJECTED_BY_AUDITOR']);
                if ($branchId !== null) {
                    $q->where('branch_id', $branchId);
                }
                if (! $actor->isTenantAdmin()) {
                    $q->where('batch_scope', 'REGULAR_STAFF');
                }
            })
            ->get();

        $config = $this->bpjsCalculator->configForTenant($tenant->id);
        $identities = $this->revealIdentities($tenant->id, $items, $actor, 'EXPORT_1721_A1', $branchId, $ipAddress);

        $grouped = $items->groupBy('employee_id');
        $forms = [];
        $seq = 0;

        foreach ($grouped as $empItems) {
            /** @var Employee|null $emp */
            $emp = $empItems->first()?->employee;
            if (! $emp instanceof Employee) {
                continue;
            }
            $seq++;
            $idData = $identities[$emp->tax_id_vault_ref ?? ''] ?? ['nik' => null, 'npwp' => null];
            $ptkpStatus = (string) ($emp->ptkp_status ?: 'TK/0');
            $ptkpAnnual = (float) Pph21TerCatalog::resolveAnnualPtkp($ptkpStatus);

            $regularGross = 0.0;
            $tunjanganPajak = 0.0;
            $tunjanganLain = 0.0;
            $premiBpjs = 0.0;
            $thrBonus = 0.0;
            $jhtJpEmp = 0.0;
            $pph21Paid = 0.0;
            $months = [];

            foreach ($empItems as $item) {
                $ym = (string) ($item->payrollBatch?->period_year_month ?? '');
                if ($ym !== '') {
                    $months[$ym] = true;
                }
                $regularGross += (float) $item->base_salary;
                $tunjanganPajak += (float) $item->pph21_gross_up_allowance;
                $tunjanganLain += (float) $item->allowances_amount + (float) $item->overtime_amount;
                $premiBpjs += (float) $item->bpjs_kes_employer + (float) $item->bpjs_jkk_employer + (float) $item->bpjs_jkm_employer;
                $thrBonus += (float) $item->thr_amount + (float) $item->bonus_amount;
                $jhtJpEmp += (float) $item->bpjs_jht_employee + (float) $item->bpjs_jp_employee;
                $pph21Paid += (float) $item->pph21_employee;
            }

            $monthsWorked = max(1, count($months));
            $totalBruto = round($regularGross + $tunjanganPajak + $tunjanganLain + $premiBpjs + $thrBonus, 2);
            $biayaJabatan = min(round($totalBruto * 0.05, 0), 500_000.0 * $monthsWorked);
            $totalPengurang = round($biayaJabatan + $jhtJpEmp, 2);
            $netoSetahun = max(0.0, round($totalBruto - $totalPengurang, 2));
            $pasal17 = $this->pph21Calculator->calculatePasal17Progressive($netoSetahun, $ptkpStatus);
            $selisih = round($pasal17['annual_tax'] - $pph21Paid, 2);

            $forms[] = [
                'no_1721_a1' => sprintf('1.1-12.%02d-%07d', $taxYear % 100, $seq),
                'tax_year' => $taxYear,
                'months_worked' => $monthsWorked,
                'employee_code' => (string) $emp->employee_code,
                'employee_name' => (string) $emp->full_name,
                'position_title' => (string) ($emp->position_title ?? 'Karyawan'),
                'nik' => $this->digitsOrZero($idData['nik'] ?: ''),
                'npwp' => $this->digitsOrZero($idData['npwp'] ?: $idData['nik'] ?: ''),
                'ptkp_status' => $ptkpStatus,
                'gaji_pokok' => round($regularGross, 2),
                'tunjangan_pph' => round($tunjanganPajak, 2),
                'tunjangan_lain_lembur' => round($tunjanganLain, 2),
                'premi_asuransi_pemberi_kerja' => round($premiBpjs, 2),
                'thr_bonus' => round($thrBonus, 2),
                'jumlah_penghasilan_bruto' => $totalBruto,
                'biaya_jabatan' => round($biayaJabatan, 2),
                'iuran_pensiun_jht_jp' => round($jhtJpEmp, 2),
                'jumlah_pengurang' => $totalPengurang,
                'penghasilan_neto_setahun' => $netoSetahun,
                'ptkp' => $ptkpAnnual,
                'pkp' => $pasal17['pkp'],
                'pph21_terutang_setahun' => $pasal17['annual_tax'],
                'pph21_telah_dipotong' => round($pph21Paid, 2),
                'pph21_kurang_lebih_bayar' => $selisih,
            ];
        }

        if (strtolower($format) === 'xml') {
            $dom = new DOMDocument('1.0', 'UTF-8');
            $dom->formatOutput = true;

            $root = $dom->createElement('Formulir1721A1Bulk');
            $dom->appendChild($root);
            $root->appendChild($dom->createElement('TaxYear', (string) $taxYear));
            $root->appendChild($dom->createElement('EmployerTIN', $this->digitsOrZero((string) ($config->company_npwp ?? ''))));
            $root->appendChild($dom->createElement('EmployerName', $this->xmlText($tenant->legal_name ?: $tenant->display_name)));
            $root->appendChild($dom->createElement('SignerName', $this->xmlText((string) ($config->tax_signer_name ?: 'Authorized Officer'))));

            $list = $dom->createElement('ListOf1721A1');
            $root->appendChild($list);

            foreach ($forms as $f) {
                $node = $dom->createElement('Formulir1721A1');
                $node->appendChild($dom->createElement('CertificateNumber', $f['no_1721_a1']));
                $node->appendChild($dom->createElement('MonthsWorked', (string) $f['months_worked']));
                $node->appendChild($dom->createElement('EmployeeCode', $this->xmlText($f['employee_code'])));
                $node->appendChild($dom->createElement('EmployeeName', $this->xmlText($f['employee_name'])));
                $node->appendChild($dom->createElement('NIK', $f['nik']));
                $node->appendChild($dom->createElement('NPWP', $f['npwp']));
                $node->appendChild($dom->createElement('PtkpStatus', $f['ptkp_status']));
                $node->appendChild($dom->createElement('BaseSalary', number_format($f['gaji_pokok'], 2, '.', '')));
                $node->appendChild($dom->createElement('TaxAllowance', number_format($f['tunjangan_pph'], 2, '.', '')));
                $node->appendChild($dom->createElement('OtherAllowances', number_format($f['tunjangan_lain_lembur'], 2, '.', '')));
                $node->appendChild($dom->createElement('EmployerInsurancePremium', number_format($f['premi_asuransi_pemberi_kerja'], 2, '.', '')));
                $node->appendChild($dom->createElement('ThrAndBonus', number_format($f['thr_bonus'], 2, '.', '')));
                $node->appendChild($dom->createElement('AnnualGrossIncome', number_format($f['jumlah_penghasilan_bruto'], 2, '.', '')));
                $node->appendChild($dom->createElement('OccupationalExpense', number_format($f['biaya_jabatan'], 2, '.', '')));
                $node->appendChild($dom->createElement('EmployeePensionJhtJp', number_format($f['iuran_pensiun_jht_jp'], 2, '.', '')));
                $node->appendChild($dom->createElement('AnnualNetIncome', number_format($f['penghasilan_neto_setahun'], 2, '.', '')));
                $node->appendChild($dom->createElement('PTKP', number_format($f['ptkp'], 2, '.', '')));
                $node->appendChild($dom->createElement('PKP', number_format($f['pkp'], 2, '.', '')));
                $node->appendChild($dom->createElement('AnnualPph21Payable', number_format($f['pph21_terutang_setahun'], 2, '.', '')));
                $node->appendChild($dom->createElement('Pph21AlreadyWithheld', number_format($f['pph21_telah_dipotong'], 2, '.', '')));
                $node->appendChild($dom->createElement('YearEndAdjustmentDiff', number_format($f['pph21_kurang_lebih_bayar'], 2, '.', '')));
                $list->appendChild($node);
            }

            return [
                'content' => (string) $dom->saveXML(),
                'content_type' => 'application/xml; charset=UTF-8',
                'filename' => "1721-a1-{$taxYear}.xml",
            ];
        }

        $headers = [
            'NO_BUKTI_POTONG_1721_A1',
            'TAHUN_PAJAK',
            'JUMLAH_BULAN_BEKERJA',
            'KODE_KARYAWAN',
            'NAMA_PEGAWAI',
            'JABATAN',
            'NIK',
            'NPWP',
            'STATUS_PTKP',
            'GAJI_POKOK',
            'TUNJANGAN_PPH',
            'TUNJANGAN_LAIN_LEMBUR',
            'PREMI_ASURANSI_PEMBERI_KERJA',
            'THR_DAN_BONUS',
            'JUMLAH_PENGHASILAN_BRUTO',
            'BIAYA_JABATAN',
            'IURAN_PENSIUN_JHT_JP',
            'JUMLAH_PENGURANG',
            'PENGHASILAN_NETO_SETAHUN',
            'PTKP',
            'PKP',
            'PPH21_TERUTANG_SETAHUN',
            'PPH21_TELAH_DIPOTONG',
            'SELISIH_KURANG_LEBIH_POTONG',
        ];

        $rows = array_map(fn (array $f): array => [
            $this->csv->sanitizeCell($f['no_1721_a1']),
            (string) $f['tax_year'],
            (string) $f['months_worked'],
            $this->csv->sanitizeCell($f['employee_code']),
            $this->csv->sanitizeCell($f['employee_name']),
            $this->csv->sanitizeCell($f['position_title']),
            $f['nik'],
            $f['npwp'],
            $f['ptkp_status'],
            $this->formatNum($f['gaji_pokok'], $format),
            $this->formatNum($f['tunjangan_pph'], $format),
            $this->formatNum($f['tunjangan_lain_lembur'], $format),
            $this->formatNum($f['premi_asuransi_pemberi_kerja'], $format),
            $this->formatNum($f['thr_bonus'], $format),
            $this->formatNum($f['jumlah_penghasilan_bruto'], $format),
            $this->formatNum($f['biaya_jabatan'], $format),
            $this->formatNum($f['iuran_pensiun_jht_jp'], $format),
            $this->formatNum($f['jumlah_pengurang'], $format),
            $this->formatNum($f['penghasilan_neto_setahun'], $format),
            $this->formatNum($f['ptkp'], $format),
            $this->formatNum($f['pkp'], $format),
            $this->formatNum($f['pph21_terutang_setahun'], $format),
            $this->formatNum($f['pph21_telah_dipotong'], $format),
            $this->formatNum($f['pph21_kurang_lebih_bayar'], $format),
        ], $forms);

        return $this->renderTabular("1721-a1-{$taxYear}", '1721-A1', $headers, $rows, $format);
    }

    /**
     * @return Collection<int, PayrollBatchItem>
     */
    private function queryMonthlyItems(string $tenantId, ?string $branchId, string $periodYm, bool $isTa): Collection
    {
        return PayrollBatchItem::query()
            ->where('tenant_id', $tenantId)
            ->with(['employee', 'payrollBatch'])
            ->whereHas('payrollBatch', static function ($q) use ($branchId, $periodYm, $isTa): void {
                $q->where('period_year_month', $periodYm)
                    ->where('run_type', 'MONTHLY')
                    ->whereNotIn('status', ['REJECTED', 'REJECTED_BY_AUDITOR']);
                if ($branchId !== null) {
                    $q->where('branch_id', $branchId);
                }
                if (! $isTa) {
                    $q->where('batch_scope', 'REGULAR_STAFF');
                }
            })
            ->get();
    }

    /**
     * @return Collection<int, PayrollBatchItem>
     */
    private function queryPeriodAllItems(string $tenantId, ?string $branchId, string $periodYm, bool $isTa): Collection
    {
        return PayrollBatchItem::query()
            ->where('tenant_id', $tenantId)
            ->with(['employee', 'payrollBatch'])
            ->whereHas('payrollBatch', static function ($q) use ($branchId, $periodYm, $isTa): void {
                $q->where('period_year_month', $periodYm)
                    ->whereNotIn('status', ['REJECTED', 'REJECTED_BY_AUDITOR']);
                if ($branchId !== null) {
                    $q->where('branch_id', $branchId);
                }
                if (! $isTa) {
                    $q->where('batch_scope', 'REGULAR_STAFF');
                }
            })
            ->get();
    }

    /**
     * @param  Collection<int, PayrollBatchItem>  $items
     * @return array<string, array{nik: string|null, npwp: string|null}>
     */
    private function revealIdentities(
        string $tenantId,
        Collection $items,
        User $actor,
        string $purpose,
        ?string $branchId,
        ?string $ipAddress,
    ): array {
        $vaultRefs = $items
            ->map(static fn (PayrollBatchItem $i): ?string => $i->employee?->tax_id_vault_ref)
            ->filter()
            ->values()
            ->all();

        return $this->taxVault->revealBatchForStatutoryExport(
            tenantId: $tenantId,
            vaultRefs: $vaultRefs,
            actor: $actor,
            auditLogger: $this->auditLogger,
            exportPurpose: $purpose,
            branchId: $branchId,
            ipAddress: $ipAddress,
        );
    }

    /**
     * @param  list<string>  $headers
     * @param  list<list<string|int|float|null>>  $rows
     * @return array{content: string, content_type: string, filename: string}
     */
    private function renderTabular(
        string $baseFilename,
        string $sheetName,
        array $headers,
        array $rows,
        string $format,
    ): array {
        if (strtolower($format) === 'xlsx') {
            return [
                'content' => $this->xlsx->encode($sheetName, $headers, $rows),
                'content_type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                'filename' => "{$baseFilename}.xlsx",
            ];
        }

        $csvRows = array_merge([$headers], array_map(
            static fn (array $r): array => array_map(static fn (mixed $v): string => (string) ($v ?? ''), $r),
            $rows,
        ));

        return [
            'content' => $this->csv->encodeRows($csvRows),
            'content_type' => 'text/csv; charset=UTF-8',
            'filename' => "{$baseFilename}.csv",
        ];
    }

    private function formatNum(float $value, string $format): string|float
    {
        if (strtolower($format) === 'xlsx') {
            return round($value, 2);
        }

        return $this->csv->formatAmount($value);
    }

    private function digitsOrZero(string $raw): string
    {
        $digits = preg_replace('/\D+/', '', $raw) ?? '';

        return $digits !== '' ? $digits : '0000000000000000';
    }

    private function xmlText(string $value): string
    {
        return htmlspecialchars($value, ENT_XML1 | ENT_QUOTES, 'UTF-8');
    }
}
