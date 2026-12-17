<?php

declare(strict_types=1);

use App\Models\Branch;
use App\Models\Tenant;
use App\Services\Accounting\AccountLedgerCsvGenerator;
use App\Services\Accounting\AccountLedgerPdfGenerator;
use App\Services\Accounting\AgingReportCsvGenerator;
use App\Services\Accounting\AgingReportPdfGenerator;

it('generates Account Ledger CSV with UTF-8 BOM, Opening/Closing rows, and formula-injection sanitization', function (): void {
    $generator = new AccountLedgerCsvGenerator;

    $report = [
        'account' => [
            'id' => 'coa-1',
            'code' => '1101',
            'name' => 'Kas Cabang',
            'account_type' => 'ASSET',
            'normal_side' => 'DEBIT',
        ],
        'summary' => [
            'opening_balance' => 500000.0,
            'period_debit' => 300000.0,
            'period_credit' => 100000.0,
            'net_movement' => 200000.0,
            'closing_balance' => 700000.0,
            'entry_count' => 2,
        ],
        'entries' => [
            [
                'posting_date' => '2026-12-05',
                'journal_number' => 'JE-2026-0001',
                'branch_code' => 'JKT-01',
                'branch_name' => 'Cabang Jakarta',
                'source_type' => 'MANUAL',
                'description' => '=CMD() Setoran Modal',
                'memo' => '+Kas Masuk',
                'debit' => 300000.0,
                'credit' => 0.0,
                'running_balance' => 800000.0,
            ],
            [
                'posting_date' => '2026-12-06',
                'journal_number' => 'JE-2026-0002',
                'branch_code' => 'JKT-01',
                'branch_name' => 'Cabang Jakarta',
                'source_type' => 'MANUAL',
                'description' => 'Biaya Operasional',
                'memo' => null,
                'debit' => 0.0,
                'credit' => 100000.0,
                'running_balance' => 700000.0,
            ],
        ],
    ];

    $csv = $generator->generate($report);
    $branch = new Branch(['code' => 'JKT 01', 'name' => 'Jakarta']);

    expect($csv)->toStartWith("\xEF\xBB\xBF")
        ->and($csv)->toContain('posting_date,journal_number,branch_code,branch_name,source_type,description,memo,debit,credit,running_balance')
        ->and($csv)->toContain('OPENING_BALANCE')
        ->and($csv)->toContain('500000.00')
        ->and($csv)->toContain('"\'=CMD() Setoran Modal"')
        ->and($csv)->toContain('"\'+Kas Masuk"')
        ->and($csv)->toContain('CLOSING_BALANCE')
        ->and($csv)->toContain('300000.00,100000.00,700000.00')
        ->and($generator->buildFilename('1101', $branch, '2026-12-01', '2026-12-15'))
        ->toBe('account-ledger-1101-jkt-01-2026-12-01-to-2026-12-15.csv');
});

it('generates valid A4 PDF for Account Ledger', function (): void {
    $generator = new AccountLedgerPdfGenerator;
    $tenant = new Tenant([
        'display_name' => 'PT Uji Ledger',
        'legal_name' => 'PT Uji Ledger Nusantara',
        'entity_type' => 'PT',
        'default_timezone' => 'Asia/Jakarta',
    ]);
    $branch = new Branch(['code' => 'JKT-01', 'name' => 'Cabang Jakarta', 'timezone' => 'Asia/Jakarta']);

    $pdf = $generator->generate($tenant, $branch, [
        'branch_name' => 'Cabang Jakarta',
        'account' => [
            'id' => 'coa-1',
            'code' => '1101',
            'name' => 'Kas Cabang',
            'account_type' => 'ASSET',
            'normal_side' => 'DEBIT',
        ],
        'summary' => [
            'opening_balance' => 250000.0,
            'period_debit' => 150000.0,
            'period_credit' => 50000.0,
            'closing_balance' => 350000.0,
        ],
        'entries' => [
            [
                'posting_date' => '2026-12-05',
                'journal_number' => 'JE-2026-0001',
                'description' => 'Cash Inflow',
                'memo' => 'Topup',
                'debit' => 150000.0,
                'credit' => 0.0,
                'running_balance' => 400000.0,
            ],
        ],
    ], '2026-12-01', '2026-12-31');

    expect($pdf)->toStartWith('%PDF-')
        ->and($pdf)->toContain('ACCOUNT LEDGER')
        ->and($pdf)->toContain('1101')
        ->and($pdf)->toContain('JE-2026-0001');
});

it('generates AR & AP Aging CSV and A4 PDF outputs with formula protection and totals', function (): void {
    $csvGen = new AgingReportCsvGenerator;
    $pdfGen = new AgingReportPdfGenerator;

    $arReport = [
        'report_type' => 'AR_AGING',
        'branch_name' => 'Cabang Jakarta',
        'as_of_date' => '2026-12-15',
        'summary' => [
            'current' => 1000000.0,
            'days_1_30' => 500000.0,
            'days_31_60' => 250000.0,
            'days_61_90' => 100000.0,
            'days_over_90' => 50000.0,
            'total_outstanding' => 1900000.0,
            'document_count' => 5,
        ],
        'rows' => [
            [
                'counterparty_name' => '@PT Pelanggan Utama',
                'document_count' => 5,
                'current' => 1000000.0,
                'days_1_30' => 500000.0,
                'days_31_60' => 250000.0,
                'days_61_90' => 100000.0,
                'days_over_90' => 50000.0,
                'total_outstanding' => 1900000.0,
            ],
        ],
    ];

    $arCsv = $csvGen->generate($arReport);
    expect($arCsv)->toStartWith("\xEF\xBB\xBF")
        ->and($arCsv)->toContain('customer_name,document_count,current,days_1_30,days_31_60,days_61_90,days_over_90,total_outstanding')
        ->and($arCsv)->toContain('"\'@PT Pelanggan Utama",5,1000000.00,500000.00,250000.00,100000.00,50000.00,1900000.00')
        ->and($arCsv)->toContain('TOTAL,5,1000000.00,500000.00,250000.00,100000.00,50000.00,1900000.00');

    $tenant = new Tenant([
        'display_name' => 'PT Uji Aging',
        'legal_name' => 'PT Uji Aging Indonesia',
        'entity_type' => 'PT',
        'default_timezone' => 'Asia/Jakarta',
    ]);
    $branch = new Branch(['code' => 'JKT-01', 'name' => 'Cabang Jakarta', 'timezone' => 'Asia/Jakarta']);

    $arPdf = $pdfGen->generate($tenant, $branch, $arReport, '2026-12-15');
    $apPdf = $pdfGen->generate($tenant, null, array_merge($arReport, ['report_type' => 'AP_AGING', 'branch_name' => 'All Branches (Consolidated)']), '2026-12-15');

    expect($arPdf)->toStartWith('%PDF-')
        ->and($arPdf)->toContain('AR AGING SCHEDULE')
        ->and($apPdf)->toStartWith('%PDF-')
        ->and($apPdf)->toContain('AP AGING SCHEDULE');
});
