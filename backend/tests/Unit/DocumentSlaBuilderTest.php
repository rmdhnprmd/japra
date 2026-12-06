<?php

declare(strict_types=1);

use App\Models\ApprovalItem;
use App\Services\Shared\Documents\DocumentSlaBuilder;
use Illuminate\Support\Carbon;

function makeApprovalStub(array $attributes): ApprovalItem
{
    $item = new ApprovalItem;
    $item->forceFill(array_merge([
        'id' => '01950000-0000-7000-8000-000000000001',
        'subject_type' => 'PO',
        'status' => 'PENDING',
        'tier_level' => 1,
    ], $attributes));
    $item->setRelation('branch', null);

    return $item;
}

it('classifies active approval as on_track when plenty of SLA window remains', function (): void {
    $now = Carbon::parse('2026-12-03 10:00:00', 'UTC');
    $item = makeApprovalStub([
        'first_submitted_at' => $now->copy()->subHours(2),
        'sla_due_at' => $now->copy()->addHours(22),
    ]);

    $sla = (new DocumentSlaBuilder)->fromApprovalItem($item, 'Asia/Jakarta', null, $now);

    expect($sla['sla_state'])->toBe('on_track')
        ->and($sla['is_active'])->toBeTrue()
        ->and($sla['is_overdue'])->toBeFalse()
        ->and($sla['approver_label'])->toBe('Branch Manager')
        ->and($sla['timezone'])->toBe('Asia/Jakarta')
        ->and($sla['remaining_seconds'])->toBe(22 * 3600)
        ->and($sla['elapsed_percent'])->toBe(8);
});

it('classifies active approval as at_risk when within 4 hours or >= 75% elapsed', function (): void {
    $now = Carbon::parse('2026-12-03 14:00:00', 'UTC');
    $item = makeApprovalStub([
        'tier_level' => 2,
        'status' => 'ESCALATED',
        'first_submitted_at' => $now->copy()->subHours(21),
        'sla_due_at' => $now->copy()->addHours(3),
    ]);

    $sla = (new DocumentSlaBuilder)->fromApprovalItem($item, 'Asia/Makassar', null, $now);

    expect($sla['sla_state'])->toBe('at_risk')
        ->and($sla['is_active'])->toBeTrue()
        ->and($sla['is_overdue'])->toBeFalse()
        ->and($sla['approver_label'])->toBe('Tenant Admin / Deputy')
        ->and($sla['elapsed_percent'])->toBe(88);
});

it('classifies active approval as breached when past sla_due_at', function (): void {
    $now = Carbon::parse('2026-12-04 12:00:00', 'UTC');
    $item = makeApprovalStub([
        'first_submitted_at' => $now->copy()->subHours(26),
        'sla_due_at' => $now->copy()->subHours(2),
    ]);

    $sla = (new DocumentSlaBuilder)->fromApprovalItem($item, null, null, $now);

    expect($sla['sla_state'])->toBe('breached')
        ->and($sla['is_active'])->toBeTrue()
        ->and($sla['is_overdue'])->toBeTrue()
        ->and($sla['remaining_seconds'])->toBe(-7200)
        ->and($sla['elapsed_percent'])->toBe(100);
});

it('classifies paused approval when REQUEST_CHANGES or sla_paused_at is set', function (): void {
    $now = Carbon::parse('2026-12-03 15:00:00', 'UTC');
    $item = makeApprovalStub([
        'status' => 'REQUEST_CHANGES',
        'first_submitted_at' => $now->copy()->subHours(5),
        'sla_paused_at' => $now->copy()->subHours(2),
        'sla_due_at' => $now->copy()->addHours(10),
    ]);

    $sla = (new DocumentSlaBuilder)->fromApprovalItem($item, null, null, $now);

    expect($sla['sla_state'])->toBe('paused')
        ->and($sla['is_active'])->toBeTrue()
        ->and($sla['is_overdue'])->toBeFalse();
});

it('classifies terminal approvals as completed_on_time or completed_overdue', function (): void {
    $due = Carbon::parse('2026-12-03 17:00:00', 'UTC');

    $onTime = makeApprovalStub([
        'status' => 'APPROVED',
        'first_submitted_at' => $due->copy()->subHours(24),
        'sla_due_at' => $due,
        'decided_at' => $due->copy()->subHours(1),
    ]);
    $late = makeApprovalStub([
        'status' => 'APPROVED',
        'first_submitted_at' => $due->copy()->subHours(24),
        'sla_due_at' => $due,
        'decided_at' => $due->copy()->addHours(2),
    ]);

    $builder = new DocumentSlaBuilder;

    expect($builder->fromApprovalItem($onTime)['sla_state'])->toBe('completed_on_time')
        ->and($builder->fromApprovalItem($onTime)['is_active'])->toBeFalse()
        ->and($builder->fromApprovalItem($late)['sla_state'])->toBe('completed_overdue')
        ->and($builder->fromApprovalItem($late)['is_active'])->toBeFalse();
});
