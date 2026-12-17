<?php

declare(strict_types=1);

use App\Services\Approvals\ApprovalRuleRegistry;

it('contains all 8 canonical rule categories mapping to themselves', function (): void {
    expect(ApprovalRuleRegistry::CANONICAL_RULE_TYPES)->toHaveCount(8);

    foreach (ApprovalRuleRegistry::CANONICAL_RULE_TYPES as $ruleType) {
        expect(ApprovalRuleRegistry::ruleTypeForSubject($ruleType))->toBe($ruleType);
        expect(ApprovalRuleRegistry::subjectTypesForRule($ruleType))->toContain($ruleType);
        expect(ApprovalRuleRegistry::governedScopeSummary($ruleType))->not->toBe('');
    }
});

it('maps all 33 active subject types across ERP modules to their canonical approval rules', function (): void {
    $expected = [
        // Purchasing (8 strings incl. canonical/aliases)
        'PURCHASE_REQUISITION' => 'PURCHASE_ORDER',
        'PO' => 'PURCHASE_ORDER',
        'PURCHASE_ORDER' => 'PURCHASE_ORDER',
        'DEBIT_NOTE' => 'PURCHASE_ORDER',
        'SUPPLIER_BANK_CHANGE' => 'PURCHASE_ORDER',
        'SUPPLIER_BILL' => 'SUPPLIER_BILL',
        'SUPPLIER_BILL_VERIFY' => 'SUPPLIER_BILL',
        'AP_SETTLEMENT' => 'SUPPLIER_BILL',

        // Sales (7)
        'SO' => 'B2B_SALES',
        'SALES_ORDER' => 'B2B_SALES',
        'SALES_INVOICE' => 'B2B_SALES',
        'AR_VERIFICATION' => 'B2B_SALES',
        'CREDIT_NOTE' => 'B2B_SALES',
        'CUSTOMER_CREDIT_LIMIT' => 'B2B_SALES',
        'CUSTOMER_REFUND' => 'CUSTOMER_REFUND',

        // Inventory (3)
        'STOCK_ADJUSTMENT' => 'STOCK_ADJUSTMENT',
        'STOCK_OPNAME' => 'STOCK_ADJUSTMENT',
        'BRANCH_TRANSFER' => 'STOCK_ADJUSTMENT',

        // Finance & HR (7)
        'MANUAL_JOURNAL' => 'FINANCE_JOURNAL',
        'OPENING_BALANCE' => 'FINANCE_JOURNAL',
        'BANK_RECONCILIATION_ADJ' => 'FINANCE_JOURNAL',
        'PERIOD_LOCK' => 'FINANCE_JOURNAL',
        'PERIOD_REOPEN' => 'FINANCE_JOURNAL',
        'SHORTAGE_CLAIM_WRITE_OFF' => 'FINANCE_JOURNAL',
        'PAYROLL_FINAL' => 'FINANCE_JOURNAL',

        // POS (5)
        'POS_VOID' => 'POS_VOID',
        'POS_REFUND' => 'POS_VOID',
        'POS_COVER_SHIFT_VARIANCE' => 'POS_VOID',
        'POS_SYNC_FAILED_COVER_SHIFT' => 'POS_VOID',
        'POS_QUARANTINE_RECONCILE' => 'POS_VOID',

        // Projects & Fixed Assets (5)
        'PROJECT_MILESTONE_BILLING' => 'PROJECTS_ASSETS',
        'PROJECT_TIMESHEET' => 'PROJECTS_ASSETS',
        'ASSET_MAINTENANCE' => 'PROJECTS_ASSETS',
        'ASSET_DEPRECIATION' => 'PROJECTS_ASSETS',
        'ASSET_DISPOSAL' => 'PROJECTS_ASSETS',
    ];

    foreach ($expected as $subjectType => $canonicalRule) {
        expect(ApprovalRuleRegistry::ruleTypeForSubject($subjectType))->toBe($canonicalRule);
        expect(ApprovalRuleRegistry::ruleTypeForSubject(' '.strtolower($subjectType).' '))->toBe($canonicalRule);
        expect(ApprovalRuleRegistry::subjectTypesForRule($canonicalRule))->toContain($subjectType);
    }
});

it('excludes all 10 high-risk and zero-amount subject types from bulk approval', function (): void {
    $excluded = [
        'PAYROLL_FINAL',
        'PERIOD_REOPEN',
        'PERIOD_LOCK',
        'OPENING_BALANCE',
        'CUSTOMER_REFUND',
        'SUPPLIER_BANK_CHANGE',
        'CUSTOMER_CREDIT_LIMIT',
        'ASSET_DISPOSAL',
        'AP_SETTLEMENT',
        'SHORTAGE_CLAIM_WRITE_OFF',
    ];

    expect(ApprovalRuleRegistry::bulkExcludedSubjectTypes())->toEqualCanonicalizing($excluded);

    foreach ($excluded as $subjectType) {
        expect(ApprovalRuleRegistry::bulkExclusionReason($subjectType))->not->toBeNull();
    }

    expect(ApprovalRuleRegistry::bulkExclusionReason('PO'))->toBeNull();
    expect(ApprovalRuleRegistry::bulkExclusionReason('PURCHASE_REQUISITION'))->toBeNull();
});

it('enforces deputy bank settlement grant across all disbursement and bank mutation types', function (): void {
    expect(ApprovalRuleRegistry::requiresDeputyBankSettlementGrant('AP_SETTLEMENT'))->toBeTrue();
    expect(ApprovalRuleRegistry::requiresDeputyBankSettlementGrant('CUSTOMER_REFUND'))->toBeTrue();
    expect(ApprovalRuleRegistry::requiresDeputyBankSettlementGrant('SUPPLIER_BANK_CHANGE'))->toBeTrue();

    expect(ApprovalRuleRegistry::requiresDeputyBankSettlementGrant('PO'))->toBeFalse();
    expect(ApprovalRuleRegistry::requiresDeputyBankSettlementGrant('PURCHASE_REQUISITION'))->toBeFalse();
});
