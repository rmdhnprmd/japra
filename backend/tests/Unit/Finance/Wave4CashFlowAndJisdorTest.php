<?php

declare(strict_types=1);

use App\Models\Branch;
use App\Models\Tenant;
use App\Services\Accounting\CashFlowClassifier;
use App\Services\Accounting\CashFlowReportCsvGenerator;
use App\Services\Accounting\CashFlowReportPdfGenerator;
use App\Services\Finance\BiJisdorRateProvider;
use Illuminate\Support\Facades\Http;

it('classifies cash equivalent codes and operating investing financing counterparts accurately', function (): void {
    $classifier = new CashFlowClassifier;

    expect($classifier->isCashEquivalentCode('1101'))->toBeTrue()
        ->and($classifier->isCashEquivalentCode('1102'))->toBeTrue()
        ->and($classifier->isCashEquivalentCode('1115'))->toBeTrue()
        ->and($classifier->isCashEquivalentCode('1120'))->toBeFalse()
        ->and($classifier->isCashEquivalentCode('1199', ['1199']))->toBeTrue();

    expect($classifier->classifyCounterpart('4101', 'REVENUE'))->toBe(CashFlowClassifier::CATEGORY_OPERATING)
        ->and($classifier->classifyCounterpart('6102', 'EXPENSE'))->toBe(CashFlowClassifier::CATEGORY_OPERATING)
        ->and($classifier->classifyCounterpart('1501', 'ASSET'))->toBe(CashFlowClassifier::CATEGORY_INVESTING)
        ->and($classifier->classifyCounterpart('4206', 'REVENUE'))->toBe(CashFlowClassifier::CATEGORY_INVESTING)
        ->and($classifier->classifyCounterpart('6109', 'EXPENSE'))->toBe(CashFlowClassifier::CATEGORY_INVESTING)
        ->and($classifier->classifyCounterpart('3101', 'EQUITY'))->toBe(CashFlowClassifier::CATEGORY_FINANCING)
        ->and($classifier->classifyCounterpart('2201', 'LIABILITY'))->toBe(CashFlowClassifier::CATEGORY_FINANCING);
});

it('allocates cash deltas across multi-line counterparts and excludes pure cash transfers', function (): void {
    $classifier = new CashFlowClassifier;

    // 1. Pure internal cash transfer -> net delta is 0 -> excluded
    $transfer = $classifier->classifyJournalEntryLines(
        lines: [
            ['coa_id' => 'c1', 'code' => '1101', 'name' => 'Kas', 'account_type' => 'ASSET', 'debit' => 0, 'credit' => 500000],
            ['coa_id' => 'c2', 'code' => '1102', 'name' => 'Bank', 'account_type' => 'ASSET', 'debit' => 500000, 'credit' => 0],
        ],
        cashBankCoaIds: ['c1', 'c2'],
        cashBankCoaCodes: ['1101', '1102'],
    );
    expect($transfer)->toBe([]);

    // 2. Multi-line cash receipt: Cash +111,000 from Sales 100,000 + VAT Output 11,000
    $saleReceipt = $classifier->classifyJournalEntryLines(
        lines: [
            ['coa_id' => 'c2', 'code' => '1102', 'name' => 'Bank', 'account_type' => 'ASSET', 'debit' => 111000, 'credit' => 0],
            ['coa_id' => 'r1', 'code' => '4101', 'name' => 'Sales Revenue', 'account_type' => 'REVENUE', 'debit' => 0, 'credit' => 100000],
            ['coa_id' => 'v1', 'code' => '2110', 'name' => 'VAT Output', 'account_type' => 'LIABILITY', 'debit' => 0, 'credit' => 11000],
        ],
        cashBankCoaIds: ['c2'],
        cashBankCoaCodes: ['1102'],
    );
    expect($saleReceipt)->toHaveCount(2);
    $sumAllocated = array_sum(array_column($saleReceipt, 'amount'));
    expect($sumAllocated)->toBe(111000.0)
        ->and($saleReceipt[0]['category'])->toBe(CashFlowClassifier::CATEGORY_OPERATING);

    // 3. Inter-branch clearing line eliminated when consolidated
    $consolidatedReceipt = $classifier->classifyJournalEntryLines(
        lines: [
            ['coa_id' => 'c2', 'code' => '1102', 'name' => 'Bank', 'account_type' => 'ASSET', 'debit' => 250000, 'credit' => 0],
            ['coa_id' => 'ib', 'code' => '1190', 'name' => 'Due From', 'account_type' => 'ASSET', 'is_interbranch_clearing' => true, 'debit' => 0, 'credit' => 100000],
            ['coa_id' => 'eq', 'code' => '3101', 'name' => 'Paid-in Capital', 'account_type' => 'EQUITY', 'debit' => 0, 'credit' => 150000],
        ],
        cashBankCoaIds: ['c2'],
        cashBankCoaCodes: ['1102'],
        eliminateInterbranch: true,
    );
    expect($consolidatedReceipt)->toHaveCount(1)
        ->and($consolidatedReceipt[0]['code'])->toBe('3101')
        ->and($consolidatedReceipt[0]['category'])->toBe(CashFlowClassifier::CATEGORY_FINANCING)
        ->and($consolidatedReceipt[0]['amount'])->toBe(250000.0);
});

it('generates formula-safe Cash Flow CSV and valid A4 PDF bytes', function (): void {
    $report = [
        'view_scope' => 'BRANCH',
        'branch_id' => '01950000-0000-7000-8000-000000000002',
        'branch_name' => 'Main Branch',
        'elimination_applied' => false,
        'cash_accounts' => [
            ['coa_id' => 'c1', 'code' => '1101', 'name' => 'Kas Cabang'],
            ['coa_id' => 'c2', 'code' => '1102', 'name' => 'Bank Operasional'],
        ],
        'sections' => [
            'operating' => [
                ['coa_id' => 'r1', 'code' => '4101', 'name' => '=HYPERLINK("bad")', 'account_type' => 'REVENUE', 'amount' => 1500000.0],
                ['coa_id' => 'e1', 'code' => '6102', 'name' => 'Operating Expense', 'account_type' => 'EXPENSE', 'amount' => -350000.0],
            ],
            'investing' => [
                ['coa_id' => 'a1', 'code' => '1501', 'name' => 'Aset Tetap', 'account_type' => 'ASSET', 'amount' => -250000.0],
            ],
            'financing' => [
                ['coa_id' => 'q1', 'code' => '3101', 'name' => 'Modal Disetor', 'account_type' => 'EQUITY', 'amount' => 500000.0],
            ],
        ],
        'summary' => [
            'opening_cash' => 100000.0,
            'operating_net' => 1150000.0,
            'investing_net' => -250000.0,
            'financing_net' => 500000.0,
            'net_cash_change' => 1400000.0,
            'closing_cash' => 1500000.0,
            'ledger_closing_cash' => 1500000.0,
            'is_reconciled' => true,
        ],
    ];

    $csvGen = new CashFlowReportCsvGenerator;
    $csv = $csvGen->generate($report);

    expect($csv)->toStartWith("\xEF\xBB\xBF")
        ->and($csv)->toContain('section,account_code,account_name,amount')
        ->and($csv)->toContain('OPERATING,4101')
        ->and($csv)->toContain("'=HYPERLINK(")
        ->and($csv)->toContain('INVESTING,1501')
        ->and($csv)->toContain('FINANCING,3101')
        ->and($csv)->toContain('SUMMARY,,"Closing Cash & Equivalents",1500000.00');

    $branch = new Branch;
    $branch->name = 'Main Branch';
    $branch->code = 'MAIN';
    expect($csvGen->buildFilename($branch, '2026-01-01', '2026-01-31'))
        ->toBe('cash-flow-main-2026-01-01-to-2026-01-31.csv');

    $tenant = new Tenant;
    $tenant->name = 'PT Japra Retail';
    $tenant->default_timezone = 'Asia/Jakarta';

    $pdfGen = new CashFlowReportPdfGenerator;
    $pdf = $pdfGen->generate($tenant, $branch, $report, '2026-01-01', '2026-01-31');

    expect($pdf)->toStartWith('%PDF-1.4')
        ->and(trim($pdf))->toEndWith('%%EOF')
        ->and($pdf)->toContain('CASH FLOW STATEMENT')
        ->and($pdf)->toContain('OPERATING ACTIVITIES')
        ->and($pdf)->toContain('INVESTING ACTIVITIES')
        ->and($pdf)->toContain('FINANCING ACTIVITIES');
});

it('parses BI JISDOR XML payloads and fails cleanly when upstream is unavailable', function (): void {
    $provider = new BiJisdorRateProvider;

    $xmlWithNilai = <<<'XML'
<?xml version="1.0" encoding="utf-8"?>
<DataSet xmlns="http://www.bi.go.id/">
  <diffgr:diffgram xmlns:msdata="urn:schemas-microsoft-com:xml-msdata" xmlns:diffgr="urn:schemas-microsoft-com:xml-diffgr">
    <NewDataSet xmlns="">
      <Table>
        <id_subkursasing>1</id_subkursasing>
        <nil_subkursasing>1</nil_subkursasing>
        <mts_subkursasing>USD</mts_subkursasing>
        <nilai>16245.50</nilai>
        <tgl_subkursasing>2026-12-14T00:00:00+07:00</tgl_subkursasing>
      </Table>
    </NewDataSet>
  </diffgr:diffgram>
</DataSet>
XML;

    Http::fake([
        'https://www.bi.go.id/*' => Http::sequence()
            ->push($xmlWithNilai, 200, ['Content-Type' => 'application/xml'])
            ->push('Service Unavailable', 503),
    ]);

    $okResult = $provider->fetchLatestRate();
    expect($okResult['ok'])->toBeTrue()
        ->and($okResult['rate'])->toBe(16245.5)
        ->and($okResult['effective_date'])->toBe('2026-12-14');

    $xmlWithBuySell = <<<'XML'
<?xml version="1.0" encoding="utf-8"?>
<NewDataSet>
  <Table>
    <beli_subkursasing>16100</beli_subkursasing>
    <jual_subkursasing>16300</jual_subkursasing>
    <tgl_subkursasing>2026-12-11T00:00:00+07:00</tgl_subkursasing>
  </Table>
</NewDataSet>
XML;

    $midpointResult = $provider->parseXmlPayload($xmlWithBuySell);
    expect($midpointResult['ok'])->toBeTrue()
        ->and($midpointResult['rate'])->toBe(16200.0)
        ->and($midpointResult['effective_date'])->toBe('2026-12-11');

    $unavailableResult = $provider->fetchLatestRate();
    expect($unavailableResult['ok'])->toBeFalse()
        ->and($unavailableResult['error'])->toBe('JISDOR_UPSTREAM_UNAVAILABLE');

    $malformedResult = $provider->parseXmlPayload('<broken-xml');
    expect($malformedResult['ok'])->toBeFalse()
        ->and($malformedResult['error'])->toBe('JISDOR_UPSTREAM_UNAVAILABLE');
});
