<?php

declare(strict_types=1);

use App\Models\AccountingPeriod;
use App\Models\ApprovalItem;
use App\Models\BankReconciliation;
use App\Models\BankStatementLine;
use App\Models\Branch;
use App\Models\EmployeeShortageClaim;
use App\Models\JournalEntry;
use App\Models\JournalEntryLine;
use App\Models\TaxAmendmentRecord;
use App\Models\User;
use App\Services\Finance\FinanceDocumentTraceService;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Symfony\Component\Uid\Uuid;

function makeFinUser(string $name): User
{
    $u = new User;
    $u->id = Uuid::v7()->toRfc4122();
    $u->full_name = $name;

    return $u;
}

function makeFinBranch(string $code, string $name): Branch
{
    $b = new Branch;
    $b->id = Uuid::v7()->toRfc4122();
    $b->code = $code;
    $b->name = $name;

    return $b;
}

function makeJeLine(float $debit, float $credit): JournalEntryLine
{
    $line = new JournalEntryLine;
    $line->id = Uuid::v7()->toRfc4122();
    $line->debit = $debit;
    $line->credit = $credit;

    return $line;
}

it('builds 100% completed trace for normal system, manual, and reversed journal entries', function (): void {
    $service = new FinanceDocumentTraceService;
    $tenantId = Uuid::v7()->toRfc4122();
    $creator = makeFinUser('Dewi Accountant');

    $je = new JournalEntry;
    $je->id = Uuid::v7()->toRfc4122();
    $je->tenant_id = $tenantId;
    $je->journal_number = 'JRN-2026-001';
    $je->source_type = 'MANUAL';
    $je->source_id = Uuid::v7()->toRfc4122();
    $je->status = 'POSTED';
    $je->posting_date = Carbon::parse('2026-12-01');
    $je->transaction_date = Carbon::parse('2026-12-01T10:00:00Z');
    $je->created_at = Carbon::parse('2026-12-01T10:05:00Z');
    $je->setRelation('creator', $creator);
    $je->setRelation('lines', new Collection([makeJeLine(500000, 0), makeJeLine(0, 500000)]));

    $manualTrace = $service->forJournalEntry($je);
    expect($manualTrace['flow_key'])->toBe('finance_journal');
    expect($manualTrace['progress_percent'])->toBe(100);
    expect($manualTrace['current_stage_key'])->toBe('posted');
    expect(collect($manualTrace['steps'])->pluck('key')->all())->toBe(['approval', 'posted']);

    // When reversed, appends reversal step & links contra journal
    $rev = new JournalEntry;
    $rev->id = Uuid::v7()->toRfc4122();
    $rev->tenant_id = $tenantId;
    $rev->journal_number = 'REV-2026-001';
    $rev->source_type = 'REVERSAL';
    $rev->reversal_of_journal_id = $je->id;
    $rev->status = 'POSTED';
    $rev->posting_date = Carbon::parse('2026-12-02');
    $rev->created_at = Carbon::parse('2026-12-02T09:00:00Z');
    $rev->setRelation('creator', $creator);
    $rev->setRelation('parentEntry', $je);
    $rev->setRelation('lines', new Collection([makeJeLine(0, 500000), makeJeLine(500000, 0)]));

    $je->setRelation('reversalEntry', $rev);
    $reversedOrigTrace = $service->forJournalEntry($je);
    expect(collect($reversedOrigTrace['steps'])->pluck('key')->all())->toBe(['approval', 'posted', 'reversal']);
    expect($reversedOrigTrace['current_stage_key'])->toBe('reversal');
    expect($reversedOrigTrace['progress_percent'])->toBe(100);

    $revTrace = $service->forJournalEntry($rev);
    expect(collect($revTrace['steps'])->pluck('key')->all())->toBe(['original_journal', 'reversal_journal']);
    expect($revTrace['steps'][0]['documents'][0]['href'])->toBe('/finance/journals/'.$je->id);
});

it('builds Bank Reconciliation trace with conditional variance approval stage and adjustment journal', function (): void {
    $service = new FinanceDocumentTraceService;
    $tenantId = Uuid::v7()->toRfc4122();
    $user = makeFinUser('Dewi Accountant');

    $lineMatched = new BankStatementLine;
    $lineMatched->id = Uuid::v7()->toRfc4122();
    $lineMatched->is_matched = true;

    $recZero = new BankReconciliation;
    $recZero->id = Uuid::v7()->toRfc4122();
    $recZero->tenant_id = $tenantId;
    $recZero->reconciliation_number = 'REC-001';
    $recZero->status = 'IN_PROGRESS';
    $recZero->statement_date = Carbon::parse('2026-11-30');
    $recZero->statement_ending_balance = 10000000;
    $recZero->difference_amount = 0;
    $recZero->created_at = Carbon::parse('2026-12-01T09:00:00Z');
    $recZero->setRelation('reconciler', $user);
    $recZero->setRelation('lines', new Collection([$lineMatched]));

    $traceZero = $service->forBankReconciliation($recZero);
    expect(collect($traceZero['steps'])->pluck('key')->all())->toBe(['statement', 'matching', 'reconciled']);
    expect($traceZero['current_stage_key'])->toBe('matching');

    $recVar = new BankReconciliation;
    $recVar->id = Uuid::v7()->toRfc4122();
    $recVar->tenant_id = $tenantId;
    $recVar->reconciliation_number = 'REC-002';
    $recVar->status = 'PENDING_APPROVAL';
    $recVar->statement_date = Carbon::parse('2026-11-30');
    $recVar->statement_ending_balance = 10050000;
    $recVar->difference_amount = 50000;
    $recVar->created_at = Carbon::parse('2026-12-01T09:00:00Z');
    $recVar->setRelation('reconciler', $user);
    $recVar->setRelation('lines', new Collection([$lineMatched]));

    $approval = new ApprovalItem;
    $approval->id = Uuid::v7()->toRfc4122();
    $approval->subject_type = 'BANK_RECONCILIATION_ADJ';
    $approval->subject_id = $recVar->id;
    $approval->status = 'PENDING';
    $approval->tier_level = 1;
    $approval->created_at = Carbon::parse('2026-12-01T09:10:00Z');

    $traceVar = $service->forBankReconciliation($recVar, activeApproval: $approval);
    expect(collect($traceVar['steps'])->pluck('key')->all())->toBe(['statement', 'matching', 'variance_approval', 'reconciled']);
    expect($traceVar['current_stage_key'])->toBe('variance_approval');
    expect($traceVar['steps'][2]['documents'][0]['href'])->toBe('/approvals/'.$approval->id);
});

it('handles REOPENED_48H re-lock and omits responsibility/reminder on PENDING_COMPLIANCE_CLEARANCE', function (): void {
    $service = new FinanceDocumentTraceService;
    $tenantId = Uuid::v7()->toRfc4122();
    $branch = makeFinBranch('JKT-01', 'Cabang Jakarta');
    $user = makeFinUser('Budi Manager');

    $guards = [
        ['key' => 'open_pos_shifts', 'passed' => true, 'count' => 0, 'label' => 'Open POS Shifts', 'detail' => 'ok'],
        ['key' => 'unsynced_offline_devices', 'passed' => true, 'count' => 0, 'label' => 'Unsynced Offline POS Devices', 'detail' => 'ok'],
        ['key' => 'pending_anomalies', 'passed' => true, 'count' => 0, 'label' => 'Pending Sync / Anomaly Audits', 'detail' => 'ok'],
    ];

    $reopened = new AccountingPeriod;
    $reopened->id = Uuid::v7()->toRfc4122();
    $reopened->tenant_id = $tenantId;
    $reopened->branch_id = $branch->id;
    $reopened->period_year_month = '2026-11';
    $reopened->status = 'REOPENED_48H';
    $reopened->reopen_count = 1;
    $reopened->reopen_window_ends_at = Carbon::parse('2026-12-04T00:00:00Z');
    $reopened->setRelation('branch', $branch);
    $reopened->setRelation('reopenRequester', $user);

    $traceReopen = $service->forAccountingPeriod($reopened, $guards);
    expect($traceReopen['current_stage_key'])->toBe('lock');
    expect(collect($traceReopen['steps'])->pluck('key')->all())->toBe(['open', 'lock', 'locked', 'reopen']);
    expect($traceReopen['steps'][1]['is_current_stage'])->toBeTrue();
    expect($traceReopen['steps'][1]['status_label'])->toBe('Awaiting Re-Lock');

    $compliance = clone $reopened;
    $compliance->status = 'PENDING_COMPLIANCE_CLEARANCE';
    $compliance->reopen_count = 3;
    $traceCompliance = $service->forAccountingPeriod($compliance, $guards);
    expect($traceCompliance['current_stage_key'])->toBe('reopen');
    expect($traceCompliance['steps'][3]['status'])->toBe('warning');
    expect($traceCompliance['steps'][3]['status_label'])->toBe('Pending Platform Compliance');
    expect($traceCompliance['steps'][3]['next_responsibility'] ?? null)->toBeNull();
    expect($traceCompliance['steps'][3]['reminder'] ?? null)->toBeNull();
});

it('builds Shortage Claim and Tax Amendment traces accurately', function (): void {
    $service = new FinanceDocumentTraceService;
    $tenantId = Uuid::v7()->toRfc4122();
    $emp = makeFinUser('Kasir Budi');

    $journal = new JournalEntry;
    $journal->id = Uuid::v7()->toRfc4122();
    $journal->journal_number = 'JRN-CLM-01';
    $journal->status = 'POSTED';

    $claim = new EmployeeShortageClaim;
    $claim->id = Uuid::v7()->toRfc4122();
    $claim->tenant_id = $tenantId;
    $claim->source_type = 'SHIFT_VARIANCE';
    $claim->total_claim_amount = 500000;
    $claim->deducted_amount = 500000;
    $claim->remaining_balance = 0;
    $claim->status = 'FULLY_SETTLED';
    $claim->settlement_method = 'CASH_DEPOSIT';
    $claim->created_at = Carbon::parse('2026-12-01T08:00:00Z');
    $claim->resolved_at = Carbon::parse('2026-12-02T10:00:00Z');
    $claim->setRelation('employeeUser', $emp);
    $claim->setRelation('resolver', makeFinUser('Dewi Accountant'));
    $claim->setRelation('settlementJournalEntry', $journal);

    $claimTrace = $service->forShortageClaim($claim);
    expect($claimTrace['current_stage_key'])->toBe('settled');
    expect($claimTrace['progress_percent'])->toBe(100);
    expect($claimTrace['steps'][2]['documents'][0]['href'])->toBe('/finance/journals/'.$journal->id);

    $tax = new TaxAmendmentRecord;
    $tax->id = Uuid::v7()->toRfc4122();
    $tax->tenant_id = $tenantId;
    $tax->tax_type = 'PPN';
    $tax->original_period_ym = '2026-10';
    $tax->amended_period_ym = '2026-11';
    $tax->dpp_amount = 1000000;
    $tax->tax_amount = 110000;
    $tax->status = 'EXPORTED_DRAFT';
    $tax->created_at = Carbon::parse('2026-12-01T08:00:00Z');

    $taxTrace = $service->forTaxAmendment($tax);
    expect($taxTrace['current_stage_key'])->toBe('filed');
    expect($taxTrace['steps'][1]['status'])->toBe('completed');
    expect($taxTrace['steps'][2]['status'])->toBe('active');
});
