<?php

declare(strict_types=1);

use App\Models\Branch;
use App\Services\Accounting\FinancialReportCsvGenerator;

it('generates Trial Balance CSV with UTF-8 BOM, raw numbers, totals, and formula injection protection', function (): void {
    $generator = new FinancialReportCsvGenerator;

    $report = [
        'rows' => [
            [
                'code' => '1101',
                'name' => '=SUM(A1:A2) Kas Operasional',
                'account_type' => 'ASSET',
                'debit' => 1500000.5,
                'credit' => 0.0,
                'net_balance' => 1500000.5,
            ],
            [
                'code' => '2101',
                'name' => 'Hutang Dagang',
                'account_type' => 'LIABILITY',
                'debit' => 0.0,
                'credit' => 1500000.5,
                'net_balance' => -1500000.5,
            ],
        ],
        'totals' => [
            'debit' => 1500000.5,
            'credit' => 1500000.5,
            'is_balanced' => true,
        ],
    ];

    $csv = $generator->generateTrialBalance($report);

    expect($csv)->toStartWith("\xEF\xBB\xBF")
        ->and($csv)->toContain('account_code,account_name,account_type,debit,credit,net_balance')
        ->and($csv)->toContain('1101,"\'=SUM(A1:A2) Kas Operasional",ASSET,1500000.50,0.00,1500000.50')
        ->and($csv)->toContain('2101,"Hutang Dagang",LIABILITY,0.00,1500000.50,-1500000.50')
        ->and($csv)->toContain('TOTAL,Total,,1500000.50,1500000.50,0.00');
});

it('generates Profit & Loss CSV with sections, negative loss values unescaped, and summary rows', function (): void {
    $generator = new FinancialReportCsvGenerator;

    $report = [
        'sections' => [
            'revenue' => [
                ['code' => '4101', 'name' => 'Penjualan Retail', 'amount' => 1000000.0],
            ],
            'cogs' => [
                ['code' => '5101', 'name' => 'HPP Barang', 'amount' => 700000.0],
            ],
            'expenses' => [
                ['code' => '6101', 'name' => '+Biaya Listrik', 'amount' => 500000.0],
            ],
        ],
        'summary' => [
            'total_revenue' => 1000000.0,
            'total_cogs' => 700000.0,
            'gross_profit' => 300000.0,
            'total_expenses' => 500000.0,
            'net_profit' => -200000.0,
        ],
    ];

    $csv = $generator->generateProfitAndLoss($report);

    expect($csv)->toStartWith("\xEF\xBB\xBF")
        ->and($csv)->toContain('section,account_code,account_name,amount')
        ->and($csv)->toContain('REVENUE,4101,"Penjualan Retail",1000000.00')
        ->and($csv)->toContain('COGS,5101,"HPP Barang",700000.00')
        ->and($csv)->toContain('EXPENSE,6101,"\'+Biaya Listrik",500000.00')
        ->and($csv)->toContain('SUMMARY,,"Total Revenue",1000000.00')
        ->and($csv)->toContain('SUMMARY,,"Total Cost of Goods Sold",700000.00')
        ->and($csv)->toContain('SUMMARY,,"Gross Profit",300000.00')
        ->and($csv)->toContain('SUMMARY,,"Total Operating Expenses",500000.00')
        ->and($csv)->toContain('SUMMARY,,"Net Profit / (Loss)",-200000.00');
});

it('generates Balance Sheet CSV and builds sanitized filenames', function (): void {
    $generator = new FinancialReportCsvGenerator;

    $report = [
        'sections' => [
            'assets' => [
                ['code' => '1101', 'name' => 'Kas Utama', 'balance' => 2500000.0],
            ],
            'liabilities' => [
                ['code' => '2101', 'name' => 'Hutang Usaha', 'balance' => 1000000.0],
            ],
            'equity' => [
                ['code' => '3101', 'name' => '@Modal Disetor', 'balance' => 1700000.0],
            ],
        ],
        'summary' => [
            'total_assets' => 2500000.0,
            'total_liabilities' => 1000000.0,
            'total_equity' => 1700000.0,
            'current_period_net_profit' => -200000.0,
            'total_liabilities_and_equity' => 2500000.0,
        ],
    ];

    $csv = $generator->generateBalanceSheet($report);

    expect($csv)->toStartWith("\xEF\xBB\xBF")
        ->and($csv)->toContain('section,account_code,account_name,balance')
        ->and($csv)->toContain('ASSET,1101,"Kas Utama",2500000.00')
        ->and($csv)->toContain('LIABILITY,2101,"Hutang Usaha",1000000.00')
        ->and($csv)->toContain('EQUITY,3101,"\'@Modal Disetor",1700000.00')
        ->and($csv)->toContain('SUMMARY,,"Total Assets",2500000.00')
        ->and($csv)->toContain('SUMMARY,,"Current Period Net Profit / (Loss)",-200000.00')
        ->and($csv)->toContain('SUMMARY,,"Total Liabilities & Equity",2500000.00');

    $branch = new Branch(['code' => 'JKT 01', 'name' => 'Jakarta Pusat']);
    expect($generator->buildFilename('trial-balance', $branch, '2026-12-01', '2026-12-14'))
        ->toBe('trial-balance-jkt-01-2026-12-01-to-2026-12-14.csv')
        ->and($generator->buildFilename('profit-loss', null, null, null))
        ->toBe('profit-loss-consolidated-all-periods.csv')
        ->and($generator->buildFilename('balance-sheet', $branch, null, null, '2026-12-14'))
        ->toBe('balance-sheet-jkt-01-as-of-2026-12-14.csv');
});
