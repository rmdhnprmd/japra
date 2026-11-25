<?php

declare(strict_types=1);

use App\Enums\ComplianceWorkflowStatus;
use App\Enums\PeriodLockErrorCode;
use App\Enums\RuleCode;
use App\Enums\SecurityAuditEventType;
use App\Enums\SecurityErrorCode;
use Tests\Support\RlsAndSodTestHarness;

it('maintains exact canonical enum counts synchronized with Tech 02 & PRD 07', function (): void {
    expect(RuleCode::cases())->toHaveCount(24)
        ->and(SecurityErrorCode::cases())->toHaveCount(11)
        ->and(PeriodLockErrorCode::cases())->toHaveCount(4)
        ->and(ComplianceWorkflowStatus::cases())->toHaveCount(4)
        ->and(SecurityAuditEventType::cases())->toHaveCount(7);
});

it('produces valid 8-attribute StructuredBlockPayload for every canonical RuleCode', function (): void {
    foreach (RuleCode::cases() as $ruleCode) {
        $overrideMode = $ruleCode === RuleCode::HARD_CAP_EXCEEDED
            ? 'HARD_CAP_EXCEEDED'
            : ($ruleCode === RuleCode::MANAGER_LIMIT_EXCEEDED ? 'SINGLE_OWNER_ALLOWED' : 'NONE');

        RlsAndSodTestHarness::assertStructuredBlockPayload(
            code: $ruleCode,
            category: $ruleCode->category(),
            overrideMode: $overrideMode,
        );
    }
});

it('produces valid 8-attribute StructuredBlockPayload for SecurityErrorCode and PeriodLockErrorCode', function (): void {
    foreach (SecurityErrorCode::cases() as $code) {
        $overrideMode = $code === SecurityErrorCode::AUDITOR_SIGN_OFF_REQUIRED
            ? 'AUDITOR_SIGN_OFF_REQUIRED'
            : 'NONE';

        RlsAndSodTestHarness::assertStructuredBlockPayload($code, 'BLOCK', $overrideMode);
    }

    foreach (PeriodLockErrorCode::cases() as $code) {
        RlsAndSodTestHarness::assertStructuredBlockPayload($code, 'BLOCK', 'NONE');
    }
});

it('keeps PHP enums synchronized 1:1 with frontend @japra/api-contract TypeScript source', function (): void {
    $tsPath = dirname(__DIR__, 3).'/frontend/packages/api-contract/src/index.ts';
    expect(file_exists($tsPath))->toBeTrue();

    $tsContent = (string) file_get_contents($tsPath);

    foreach (RuleCode::cases() as $case) {
        expect($tsContent)->toContain('"'.$case->value.'"');
    }

    foreach (SecurityErrorCode::cases() as $case) {
        expect($tsContent)->toContain('"'.$case->value.'"');
    }

    foreach (PeriodLockErrorCode::cases() as $case) {
        expect($tsContent)->toContain('"'.$case->value.'"');
    }

    foreach (SecurityAuditEventType::cases() as $case) {
        expect($tsContent)->toContain('"'.$case->value.'"');
    }
});

