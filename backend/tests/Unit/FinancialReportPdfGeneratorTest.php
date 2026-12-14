<?php

declare(strict_types=1);

use App\Models\Branch;
use App\Models\Tenant;
use App\Services\Accounting\FinancialReportPdfGenerator;

it('generates Trial Balance PDF in branch scope including balanced, out-of-balance, and multi-page rendering', function (): void {
    $tenant = new Tenant([
        'legal_name' => 'PT Japra Nusantara Retail',
        'display_name' => 'Japra Nusantara',
        'default_timezone' => 'Asia/Jakarta',
    ]);
    $branch = new Branch([
        'name' => 'Cabang Jakarta Pusat',
        'code' => 'JKT-01',
        'address' => 'Jl. Sudirman No. 10, Jakarta',
        'phone_number' => '021-5550100',
        'timezone' => 'Asia/Jakarta',
    ]);

    $rows = [];
    for ($i = 1; $i <= 45; $i++) {
        $code = sprintf('1%03d', $i);
        $isDebit = $i % 2 === 1;
        $rows[] = [
            'coa_id' => 'coa-'.$i,
            'code' => $code,
            'name' => sprintf('Akun Operasional Nomor %02d Dengan Nama Panjang Untuk Uji Bungkus Teks', $i),
            'account_type' => $isDebit ? 'ASSET' : 'LIABILITY',
            'is_interbranch_clearing' => false,
            'debit' => $isDebit ? 1000000.0 : 0.0,
            'credit' => $isDebit ? 0.0 : 1000000.0,
            'net_balance' => $isDebit ? 1000000.0 : -1000000.0,
        ];
    }

    $generator = new FinancialReportPdfGenerator;

    $balancedReport = [
        'view_scope' => 'BRANCH',
        'branch_id' => 'branch-jkt-01',
        'branch_name' => 'Cabang Jakarta Pusat',
        'elimination_applied' => false,
        'eliminated_interbranch_accounts' => [],
        'rows' => $rows,
        'totals' => [
            'debit' => 23000000.0,
            'credit' => 23000000.0,
            'is_balanced' => true,
        ],
    ];

    $balancedPdf = $generator->generateTrialBalance($tenant, $branch, $balancedReport, '2026-12-01', '2026-12-14');

    expect($balancedPdf)->toStartWith('%PDF-1.4')
        ->and($balancedPdf)->toContain('%%EOF')
        ->and($balancedPdf)->toContain('/BaseFont /Urbanist-Regular')
        ->and($balancedPdf)->toContain('/BaseFont /Urbanist-Bold')
        ->and($balancedPdf)->toContain('/BaseFont /JetBrainsMono-Regular')
        ->and($balancedPdf)->toContain('/BaseFont /JetBrainsMono-Bold')
        ->and($balancedPdf)->toContain('(TRIAL BALANCE) Tj')
        ->and($balancedPdf)->toContain('(TRIAL BALANCE \\(Continued\\)) Tj')
        ->and($balancedPdf)->not->toContain('Status:')
        ->and($balancedPdf)->not->toContain('(SCOPE) Tj')
        ->and($balancedPdf)->not->toContain('(GENERATED) Tj')
        ->and($balancedPdf)->toContain('(Generated: ')
        ->and($balancedPdf)->toContain('(TOTAL DEBITS) Tj')
        ->and($balancedPdf)->toContain('(Cabang Jakarta Pusat \\(JKT-01\\)) Tj')
        ->and($balancedPdf)->toContain('(Page 2 of ')
        ->and($balancedPdf)->toContain('(01 Dec 2026 - 14 Dec 2026) Tj');

    $unbalancedReport = [
        'view_scope' => 'BRANCH',
        'branch_id' => 'branch-jkt-01',
        'branch_name' => 'Cabang Jakarta Pusat',
        'elimination_applied' => false,
        'eliminated_interbranch_accounts' => [],
        'rows' => array_slice($rows, 0, 2),
        'totals' => [
            'debit' => 1000000.0,
            'credit' => 1500000.0,
            'is_balanced' => false,
        ],
    ];

    $unbalancedPdf = $generator->generateTrialBalance($tenant, $branch, $unbalancedReport, '2026-12-01', '2026-12-14');

    expect($unbalancedPdf)->toStartWith('%PDF-1.4')
        ->and($unbalancedPdf)->not->toContain('Status:')
        ->and($unbalancedPdf)->toContain('(-Rp 500.000) Tj');
});

it('generates Profit & Loss PDF in consolidated scope for both net profit and net loss without Main Branch fallback', function (): void {
    $tenant = new Tenant([
        'legal_name' => 'PT Japra Nusantara Retail',
        'display_name' => 'Japra Nusantara',
        'default_timezone' => 'Asia/Jakarta',
    ]);
    $generator = new FinancialReportPdfGenerator;

    $profitReport = [
        'view_scope' => 'CONSOLIDATED',
        'branch_id' => null,
        'branch_name' => 'All Branches (Consolidated)',
        'elimination_applied' => true,
        'sections' => [
            'revenue' => [
                ['coa_id' => 'rev-1', 'code' => '4100', 'name' => 'Sales Revenue', 'amount' => 15000000.0],
            ],
            'cogs' => [
                ['coa_id' => 'cogs-1', 'code' => '5100', 'name' => 'Cost of Goods Sold', 'amount' => 6000000.0],
            ],
            'expenses' => [
                ['coa_id' => 'exp-1', 'code' => '6100', 'name' => 'Store Rent & Utilities', 'amount' => 2500000.0],
            ],
        ],
        'summary' => [
            'total_revenue' => 15000000.0,
            'total_cogs' => 6000000.0,
            'gross_profit' => 9000000.0,
            'total_expenses' => 2500000.0,
            'net_profit' => 6500000.0,
        ],
    ];

    $profitPdf = $generator->generateProfitAndLoss($tenant, null, $profitReport, '2026-12-01', '2026-12-14');

    expect($profitPdf)->toStartWith('%PDF-1.4')
        ->and($profitPdf)->toContain('%%EOF')
        ->and($profitPdf)->toContain('(PROFIT & LOSS) Tj')
        ->and($profitPdf)->not->toContain('Status:')
        ->and($profitPdf)->not->toContain('(SCOPE) Tj')
        ->and($profitPdf)->not->toContain('(GENERATED) Tj')
        ->and($profitPdf)->toContain('(Generated: ')
        ->and($profitPdf)->toContain('(REVENUE) Tj')
        ->and($profitPdf)->toContain('(All Branches \\(Consolidated\\)) Tj')
        ->and($profitPdf)->not->toContain('Main Branch')
        ->and($profitPdf)->toContain('(Rp 6.500.000) Tj');

    $lossReport = [
        'view_scope' => 'CONSOLIDATED',
        'branch_id' => null,
        'branch_name' => 'All Branches (Consolidated)',
        'elimination_applied' => true,
        'sections' => [
            'revenue' => [
                ['coa_id' => 'rev-1', 'code' => '4100', 'name' => 'Sales Revenue', 'amount' => 2000000.0],
            ],
            'cogs' => [
                ['coa_id' => 'cogs-1', 'code' => '5100', 'name' => 'Cost of Goods Sold', 'amount' => 1500000.0],
            ],
            'expenses' => [
                ['coa_id' => 'exp-1', 'code' => '6100', 'name' => 'Store Rent & Utilities', 'amount' => 2000000.0],
            ],
        ],
        'summary' => [
            'total_revenue' => 2000000.0,
            'total_cogs' => 1500000.0,
            'gross_profit' => 500000.0,
            'total_expenses' => 2000000.0,
            'net_profit' => -1500000.0,
        ],
    ];

    $lossPdf = $generator->generateProfitAndLoss($tenant, null, $lossReport);

    expect($lossPdf)->toStartWith('%PDF-1.4')
        ->and($lossPdf)->not->toContain('Status:')
        ->and($lossPdf)->toContain('(All Posted Periods) Tj')
        ->and($lossPdf)->toContain('(-Rp 1.500.000) Tj')
        ->and($lossPdf)->not->toContain('Main Branch');
});

it('generates Balance Sheet PDF in consolidated scope with inter-branch elimination count and balanced status', function (): void {
    $tenant = new Tenant([
        'legal_name' => 'PT Japra Nusantara Retail',
        'display_name' => 'Japra Nusantara',
        'default_timezone' => 'Asia/Jakarta',
    ]);
    $generator = new FinancialReportPdfGenerator;

    $bsReport = [
        'view_scope' => 'CONSOLIDATED',
        'branch_id' => null,
        'branch_name' => 'All Branches (Consolidated)',
        'elimination_applied' => true,
        'eliminated_interbranch_accounts' => [
            ['coa_id' => 'ib-1', 'code' => '1190', 'name' => 'Interbranch Receivable', 'debit' => 500000.0, 'credit' => 0.0],
            ['coa_id' => 'ib-2', 'code' => '2190', 'name' => 'Interbranch Payable', 'debit' => 0.0, 'credit' => 500000.0],
        ],
        'sections' => [
            'assets' => [
                ['coa_id' => 'a-1', 'code' => '1110', 'name' => 'Cash on Hand', 'balance' => 12000000.0],
            ],
            'liabilities' => [
                ['coa_id' => 'l-1', 'code' => '2110', 'name' => 'Accounts Payable', 'balance' => 3000000.0],
            ],
            'equity' => [
                ['coa_id' => 'e-1', 'code' => '3100', 'name' => 'Paid-in Capital', 'balance' => 7000000.0],
            ],
        ],
        'summary' => [
            'total_assets' => 12000000.0,
            'total_liabilities' => 3000000.0,
            'total_equity' => 7000000.0,
            'current_period_net_profit' => 2000000.0,
            'total_liabilities_and_equity' => 12000000.0,
            'is_balanced' => true,
        ],
    ];

    $pdf = $generator->generateBalanceSheet($tenant, null, $bsReport, '2026-12-14');

    expect($pdf)->toStartWith('%PDF-1.4')
        ->and($pdf)->toContain('%%EOF')
        ->and($pdf)->toContain('(BALANCE SHEET) Tj')
        ->and($pdf)->not->toContain('Status:')
        ->and($pdf)->not->toContain('(SCOPE) Tj')
        ->and($pdf)->not->toContain('(GENERATED) Tj')
        ->and($pdf)->toContain('(Generated: ')
        ->and($pdf)->toContain('(TOTAL ASSETS) Tj')
        ->and($pdf)->toContain('(As of 14 Dec 2026) Tj')
        ->and($pdf)->toContain('(All Branches \\(Consolidated\\)) Tj')
        ->and($pdf)->toContain('2 accounts eliminated')
        ->and($pdf)->not->toContain('Main Branch');
});

it('builds sanitized PDF filenames for branch and consolidated scopes', function (): void {
    $generator = new FinancialReportPdfGenerator;
    $branch = new Branch(['name' => 'Cabang Jakarta/Pusat', 'code' => 'JKT 01/A']);

    expect($generator->buildFilename('trial-balance', null, '2026-12-01', '2026-12-14'))
        ->toBe('trial-balance-consolidated-2026-12-01-to-2026-12-14.pdf')
        ->and($generator->buildFilename('profit-loss', $branch))
        ->toBe('profit-loss-JKT-01-A-all-periods.pdf')
        ->and($generator->buildFilename('balance-sheet', null, null, null, '2026-12-14'))
        ->toBe('balance-sheet-consolidated-as-of-2026-12-14.pdf');
});
