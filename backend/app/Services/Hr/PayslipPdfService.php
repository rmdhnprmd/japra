<?php

declare(strict_types=1);

namespace App\Services\Hr;

use App\Models\Employee;
use App\Models\PayrollBatch;
use App\Models\PayrollBatchItem;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Pdf\A4PdfHelper;
use App\Services\SecurityAuditLogger;
use App\Services\Workspace\BrandIdentityResolver;

/**
 * Generates A4 PDF Slip Gaji (Payslip) documents for both REGULAR/MONTHLY and THR
 * payroll runs with PPh 21 (TER / Pasal 17), BPJS Kesehatan/TK caps, FIFO shortage
 * deductions, PII-masked identifiers, and optional RC4-128 password encryption
 * using DDMMYYYY birth date or in-memory TaxVault NIK.
 */
final class PayslipPdfService
{
    private readonly A4PdfHelper $pdf;

    private readonly BrandIdentityResolver $brandResolver;

    public function __construct(
        private readonly TaxVaultService $taxVault,
        private readonly SecurityAuditLogger $auditLogger,
        private readonly BpjsCalculator $bpjsCalculator,
        ?A4PdfHelper $pdf = null,
        ?BrandIdentityResolver $brandResolver = null,
    ) {
        $this->pdf = $pdf ?? new A4PdfHelper;
        $this->brandResolver = $brandResolver ?? new BrandIdentityResolver;
    }

    /**
     * @return array{
     *   pdf_bytes: string,
     *   filename: string,
     *   password_protected: bool,
     *   password_mode: string,
     *   has_password: bool,
     *   password_hint: string
     * }
     */
    public function generate(
        Tenant $tenant,
        PayrollBatch $batch,
        PayrollBatchItem $item,
        ?User $actor = null,
        ?string $passwordModeOverride = null,
        ?string $ipAddress = null,
        string $purpose = 'PAYSLIP_PDF_GENERATION',
    ): array {
        $batch->loadMissing(['branch.businessUnit', 'payoutBatch.items']);
        $item->loadMissing('employee');

        /** @var Employee $employee */
        $employee = $item->employee;
        $cfg = $this->bpjsCalculator->configForTenant($tenant->id);
        $passwordMode = strtoupper(trim((string) ($passwordModeOverride ?: ($cfg->payslip_password_mode ?: 'NONE'))));
        if (! in_array($passwordMode, ['NONE', 'BIRTH_DATE', 'NIK'], true)) {
            $passwordMode = 'NONE';
        }

        $password = $this->resolveEncryptionPassword(
            tenant: $tenant,
            batch: $batch,
            employee: $employee,
            mode: $passwordMode,
            actor: $actor,
            purpose: $purpose,
            ipAddress: $ipAddress,
        );

        $brand = $this->brandResolver->resolve($tenant, $batch->branch?->businessUnit, $batch->branch);
        $timezone = A4PdfHelper::resolveWorkspaceTimezone($batch->branch?->timezone, $tenant->default_timezone);
        $runType = strtoupper(trim((string) ($batch->run_type ?: 'MONTHLY')));
        $isThrRun = $runType === 'THR';
        $runLabel = $isThrRun ? 'THR KEAGAMAAN' : 'BULANAN (REGULAR)';
        $slipNo = sprintf('SLIP-%s-%s', $batch->batch_number, $employee->employee_code ?: substr($employee->id, 0, 8));

        $pages = [];
        $pageImages = [];
        $y = 788.0;
        $watermark = $batch->status === 'DRAFT' ? 'DRAFT' : null;
        $stream = $this->pdf->beginPageStream($watermark);

        // 1. Brand & Title Header
        $header = $this->pdf->drawBrandHeader($brand, 'SLIP GAJI KARYAWAN', $y, $pageImages);
        $titleBlock = $this->pdf->drawDocumentTitleBlock(
            $isThrRun ? 'SLIP THR' : 'SLIP GAJI',
            $slipNo,
            $batch->status,
            $batch->status === 'DISBURSED' ? 'positive' : 'neutral',
            $y,
        );
        $stream .= $header['stream'].$titleBlock['stream'];
        $y = min($header['bottom_y'], $titleBlock['bottom_y']) - 12.0;

        // 2. Metadata Strip
        $npwpDisplay = $cfg->company_npwp ? $this->taxVault->maskValue($cfg->company_npwp) : '-';
        $strip = $this->pdf->drawMetadataStrip($y, [
            ['label' => 'PERIODE PAJAK', 'value' => $batch->period_year_month, 'mono' => true],
            ['label' => 'TIPE RUN', 'value' => $runLabel],
            ['label' => 'TANGGAL BAYAR', 'value' => $this->pdf->formatWorkspaceTimestamp($batch->disbursed_at ?? $batch->updated_at, $timezone)],
            ['label' => 'NPWP PERUSAHAAN', 'value' => (string) $npwpDisplay, 'mono' => true],
        ]);
        $stream .= $strip['stream'];
        $y = $strip['bottom_y'] - 12.0;

        // 3. Employee & Payroll Context Cards (strictly PII-masked)
        $maskedAccount = $this->maskBankAccount($employee->bank_account_number);
        $leftLines = [];
        $this->pdf->appendWrappedInfoLine($leftLines, $employee->full_name, 230.0, A4PdfHelper::FONT_SANS_BOLD, 9.2, '0.08 0.10 0.16');
        $this->pdf->appendWrappedInfoLine(
            $leftLines,
            sprintf('Kode: %s | PTKP: %s', $employee->employee_code ?: '-', $employee->ptkp_status ?: 'TK/0'),
            230.0,
            A4PdfHelper::FONT_SANS,
            8.0,
            '0.28 0.31 0.39',
        );
        $this->pdf->appendWrappedInfoLine(
            $leftLines,
            sprintf('Jabatan: %s (%s)', $employee->position_title ?: '-', $employee->department ?: '-'),
            230.0,
            A4PdfHelper::FONT_SANS,
            8.0,
            '0.28 0.31 0.39',
        );
        $this->pdf->appendWrappedInfoLine(
            $leftLines,
            sprintf('NIK / NPWP: %s / %s', $employee->nik_masked ?: '-', $employee->npwp_masked ?: '-'),
            230.0,
            A4PdfHelper::FONT_MONO,
            7.4,
            '0.34 0.37 0.45',
        );

        $rightLines = [];
        $this->pdf->appendWrappedInfoLine(
            $rightLines,
            sprintf('Bank Transfer: %s %s', strtoupper((string) ($employee->bank_code ?: '-')), $maskedAccount),
            230.0,
            A4PdfHelper::FONT_MONO_BOLD,
            8.0,
            '0.12 0.14 0.20',
        );
        $this->pdf->appendWrappedInfoLine(
            $rightLines,
            sprintf('BPJS Kes: %s | BPJS TK: %s', $employee->bpjs_kes_number ?: '-', $employee->bpjs_tk_number ?: '-'),
            230.0,
            A4PdfHelper::FONT_MONO,
            7.4,
            '0.34 0.37 0.45',
        );
        $this->pdf->appendWrappedInfoLine(
            $rightLines,
            sprintf('Batch: %s | Skema PPh 21: %s', $batch->batch_number, strtoupper((string) ($item->pph21_mode ?: 'GROSS'))),
            230.0,
            A4PdfHelper::FONT_SANS,
            8.0,
            '0.28 0.31 0.39',
        );
        if ($isThrRun && $batch->thr_holiday_date !== null) {
            $this->pdf->appendWrappedInfoLine(
                $rightLines,
                'Hari Raya Keagamaan: '.$batch->thr_holiday_date->format('d M Y'),
                230.0,
                A4PdfHelper::FONT_SANS,
                8.0,
                '0.20 0.36 0.58',
            );
        }

        $cards = $this->pdf->drawTwoColumnInfoCards($y, 'DATA KARYAWAN', $leftLines, 'PEMBAYARAN & KEPESERTAAN', $rightLines);
        $stream .= $cards['stream'];
        $y = $cards['bottom_y'] - 14.0;

        // 4. Earnings & Deductions Line Items Table
        $rows = [];
        $pushRow = function (string $title, string $category, float $amount, string $color = '0.12 0.15 0.20') use (&$rows): void {
            if (abs($amount) < 0.005) {
                return;
            }
            $rows[] = [
                'title' => $title,
                'cells' => [
                    ['x' => 380.0, 'text' => $category, 'font' => A4PdfHelper::FONT_SANS, 'size' => 7.6, 'color' => '0.38 0.42 0.50'],
                    ['x' => A4PdfHelper::RIGHT_X - 10.0, 'text' => $this->pdf->formatIdr($amount), 'font' => A4PdfHelper::FONT_MONO_BOLD, 'size' => 8.0, 'color' => $color],
                ],
            ];
        };

        if (! $isThrRun) {
            $pushRow('Gaji Pokok (Base Salary)', 'PENERIMAAN', (float) $item->base_salary);
            $pushRow('Tunjangan Tetap (Fixed Allowance)', 'PENERIMAAN', (float) $item->allowances_amount);
            $pushRow('Uang Lembur (Overtime)', 'PENERIMAAN', (float) $item->overtime_amount);
            $pushRow('Tunjangan Hari Raya (THR)', 'PENERIMAAN', (float) $item->thr_amount);
            $pushRow('Bonus / Insentif', 'PENERIMAAN', (float) $item->bonus_amount);
            $pushRow('Tunjangan PPh 21 (Gross-Up)', 'PENERIMAAN', (float) $item->pph21_gross_up_allowance);
        } else {
            $pushRow('Tunjangan Hari Raya (THR Keagamaan)', 'PENERIMAAN', (float) $item->thr_amount ?: (float) $item->gross_salary);
            $pushRow('Tunjangan PPh 21 (Gross-Up)', 'PENERIMAAN', (float) $item->pph21_gross_up_allowance);
        }

        $pph21Emp = (float) $item->pph21_employee;
        $pph21Label = $this->buildPph21Label($item);
        if (abs($pph21Emp) >= 0.005) {
            $isRefund = $pph21Emp < 0;
            $pushRow(
                $pph21Label,
                $isRefund ? 'KOREKSI PAJAK' : 'POTONGAN PAJAK',
                $isRefund ? abs($pph21Emp) : -$pph21Emp,
                $isRefund ? '0.07 0.45 0.25' : '0.68 0.16 0.16',
            );
        } elseif ((float) $item->pph21_employer_borne > 0.0) {
            $pushRow(
                sprintf('PPh 21 Ditanggung Perusahaan (%s - NETT)', $item->pph21_ter_category ? 'TER '.$item->pph21_ter_category : 'NETT'),
                'INFO PAJAK',
                (float) $item->pph21_employer_borne,
                '0.35 0.39 0.47',
            );
        }

        $pushRow('BPJS Kesehatan - Iuran Karyawan (1%)', 'POTONGAN BPJS', -(float) $item->bpjs_kes_employee, '0.68 0.16 0.16');
        $pushRow('BPJS Ketenagakerjaan - JHT Karyawan (2%)', 'POTONGAN BPJS', -(float) $item->bpjs_jht_employee, '0.68 0.16 0.16');
        $pushRow('BPJS Ketenagakerjaan - JP Karyawan (1%)', 'POTONGAN BPJS', -(float) $item->bpjs_jp_employee, '0.68 0.16 0.16');
        $pushRow('Potongan Kasbon / Selisih Kas (FIFO PP 36/2021)', 'POTONGAN LAIN', -(float) $item->shortage_claim_deduction, '0.68 0.16 0.16');

        if ($rows === []) {
            $pushRow('Penghasilan Bruto Periode Ini', 'PENERIMAAN', (float) $item->gross_salary);
        }

        $this->pdf->drawLineItemsTable(
            documentNumber: $slipNo,
            columns: [
                ['x' => A4PdfHelper::MARGIN_X + 10.0, 'label' => '#', 'align' => 'left'],
                ['x' => A4PdfHelper::MARGIN_X + 34.0, 'label' => 'KOMPONEN GAJI / POTONGAN', 'align' => 'left'],
                ['x' => 380.0, 'label' => 'KATEGORI', 'align' => 'right'],
                ['x' => A4PdfHelper::RIGHT_X - 10.0, 'label' => 'JUMLAH (IDR)', 'align' => 'right'],
            ],
            rows: $rows,
            descWrapWidth: 220.0,
            minRowBottomY: 72.0,
            stream: $stream,
            y: $y,
            onPageBreak: function () use (&$pages, &$stream, &$pageImages, &$y, $watermark): void {
                $pages[] = ['stream' => $stream, 'images' => $pageImages];
                $pageImages = [];
                $y = 788.0;
                $stream = $this->pdf->beginPageStream($watermark);
            },
        );
        $y -= 14.0;

        // 5. Employer Contributions Notes & Take-Home Pay Financial Summary
        $employerNotes = [
            sprintf('BPJS Kesehatan Perusahaan: %s', $this->pdf->formatIdr((float) $item->bpjs_kes_employer)),
            sprintf(
                'BPJS TK Perusahaan — JKK: %s | JKM: %s',
                $this->pdf->formatIdr((float) $item->bpjs_jkk_employer),
                $this->pdf->formatIdr((float) $item->bpjs_jkm_employer),
            ),
            sprintf(
                'BPJS TK Perusahaan — JHT: %s | JP: %s',
                $this->pdf->formatIdr((float) $item->bpjs_jht_employer),
                $this->pdf->formatIdr((float) $item->bpjs_jp_employer),
            ),
            sprintf('Total Iuran Perusahaan (Non-Potongan): %s', $this->pdf->formatIdr((float) $item->bpjs_employer_total)),
        ];
        if ((float) $item->shortage_claim_carry_forward > 0.0) {
            $employerNotes[] = sprintf(
                'Sisa saldo kasbon/shortage carry-forward: %s',
                $this->pdf->formatIdr((float) $item->shortage_claim_carry_forward),
            );
        }
        $employerNotes[] = $password !== null
            ? 'Dokumen ini dilindungi password (mode: '.($passwordMode === 'BIRTH_DATE' ? 'Tanggal Lahir DDMMYYYY' : 'NIK Karyawan').').'
            : 'Dokumen resmi diterbitkan secara elektronik oleh JapraERP.';

        $wrappedNotes = [];
        foreach ($employerNotes as $note) {
            foreach ($this->pdf->wrapTextByWidth($note, A4PdfHelper::FONT_SANS, 8.2, 240.0) as $chunk) {
                $wrappedNotes[] = $chunk;
            }
        }

        $totalEmployeeDeductions = round(
            max(0.0, (float) $item->pph21_employee)
            + (float) $item->bpjs_kes_employee
            + (float) $item->bpjs_jht_employee
            + (float) $item->bpjs_jp_employee
            + (float) $item->shortage_claim_deduction,
            4,
        );

        $summaryBox = $this->pdf->drawNotesAndFinancialCards(
            topY: $y,
            notesWidth: 266.0,
            summaryX: A4PdfHelper::MARGIN_X + 279.0,
            summaryWidth: A4PdfHelper::RIGHT_X - (A4PdfHelper::MARGIN_X + 279.0),
            notesTitle: 'IURAN PERUSAHAAN & CATATAN',
            wrappedNotes: $wrappedNotes,
            summaryRows: [
                ['label' => 'Penghasilan Bruto', 'value' => $this->pdf->formatIdr((float) $item->gross_salary)],
                ['label' => 'PPh 21 Dipotong', 'value' => $this->pdf->formatIdr((float) $item->pph21_employee)],
                ['label' => 'BPJS Karyawan', 'value' => $this->pdf->formatIdr((float) $item->bpjs_kes_employee + (float) $item->bpjs_jht_employee + (float) $item->bpjs_jp_employee)],
                ['label' => 'Total Potongan', 'value' => $this->pdf->formatIdr($totalEmployeeDeductions), 'color' => '0.68 0.16 0.16'],
            ],
            grandLabel: 'GAJI BERSIH (THP)',
            grandValue: $this->pdf->formatIdr((float) $item->net_take_home_pay),
        );
        $stream .= $summaryBox['stream'];

        $pages[] = ['stream' => $stream, 'images' => $pageImages];
        $footerBrand = $this->pdf->formatBranchLabel($brand);
        $this->pdf->stampPageFooters($pages, "{$slipNo} | {$footerBrand} | Rahasia - Pribadi");

        $pdfBytes = $this->pdf->compilePdf(
            pages: $pages,
            userPassword: $password,
            ownerPassword: $password !== null ? hash_hmac('sha256', $item->id, (string) config('app.key')) : null,
        );

        return [
            'pdf_bytes' => $pdfBytes,
            'filename' => $this->pdf->sanitizeFilename($slipNo, 'payslip').'.pdf',
            'password_protected' => $password !== null,
            'password_mode' => $password !== null ? $passwordMode : 'NONE',
            'has_password' => $password !== null,
            'password_hint' => match ($password !== null ? $passwordMode : 'NONE') {
                'BIRTH_DATE' => 'Tanggal lahir format DDMMYYYY',
                'NIK' => 'Nomor Induk Kependudukan (NIK)',
                default => 'Tanpa password',
            },
        ];
    }

    private function resolveEncryptionPassword(
        Tenant $tenant,
        PayrollBatch $batch,
        Employee $employee,
        string $mode,
        ?User $actor,
        string $purpose,
        ?string $ipAddress,
    ): ?string {
        if ($mode === 'BIRTH_DATE') {
            return $employee->birth_date?->format('dmY');
        }

        if ($mode === 'NIK' && $employee->tax_id_vault_ref !== null && trim($employee->tax_id_vault_ref) !== '') {
            return $this->taxVault->revealNikForPayslip(
                tenantId: $tenant->id,
                vaultRef: $employee->tax_id_vault_ref,
                employeeId: $employee->id,
                actor: $actor,
                auditLogger: $this->auditLogger,
                purpose: $purpose,
                branchId: $batch->branch_id,
                ipAddress: $ipAddress,
            );
        }

        return null;
    }

    private function buildPph21Label(PayrollBatchItem $item): string
    {
        $mode = strtoupper((string) ($item->pph21_mode ?: 'GROSS'));
        $method = strtoupper((string) ($item->pph21_calculation_method ?: 'TER_MONTHLY'));

        if ($method === 'PASAL_17_ANNUAL') {
            $adj = (float) $item->pph21_annual_reconciliation_adjustment;
            if ($adj < 0) {
                return sprintf('PPh 21 Rekonsiliasi Tahunan Pasal 17 (%s - Lebih Bayar)', $mode);
            }

            return sprintf('PPh 21 Rekonsiliasi Tahunan Pasal 17 (%s)', $mode);
        }

        if ($item->pph21_ter_category && $item->pph21_ter_rate_percent !== null) {
            return sprintf(
                'PPh 21 TER %s (%.2f%% - %s)',
                $item->pph21_ter_category,
                (float) $item->pph21_ter_rate_percent,
                $mode,
            );
        }

        return sprintf('PPh 21 (%s)', $mode);
    }

    private function maskBankAccount(?string $raw): string
    {
        $clean = $raw !== null ? trim($raw) : '';
        if ($clean === '') {
            return '-';
        }
        if (strlen($clean) <= 4) {
            return str_repeat('*', strlen($clean));
        }

        return str_repeat('*', max(4, strlen($clean) - 4)).substr($clean, -4);
    }
}
