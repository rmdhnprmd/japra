<?php

declare(strict_types=1);

namespace App\Services\Approvals;

/**
 * Canonical 8-category registry mapping all 33 ERP approval subject_type values
 * to governed ApprovalRule buckets, Bulk Approve exclusions, and Deputy settlement gates.
 */
final class ApprovalRuleRegistry
{
    /** @var list<string> */
    public const CANONICAL_RULE_TYPES = [
        'PURCHASE_ORDER',
        'SUPPLIER_BILL',
        'B2B_SALES',
        'POS_VOID',
        'STOCK_ADJUSTMENT',
        'FINANCE_JOURNAL',
        'CUSTOMER_REFUND',
        'PROJECTS_ASSETS',
    ];

    /**
     * Maps every active subject_type across all ERP modules to its canonical ApprovalRule transaction_type.
     *
     * @var array<string, string>
     */
    public const SUBJECT_TO_RULE_MAP = [
        // Purchasing & Supplier Governance
        'PURCHASE_ORDER' => 'PURCHASE_ORDER',
        'PO' => 'PURCHASE_ORDER',
        'PURCHASE_REQUISITION' => 'PURCHASE_ORDER',
        'DEBIT_NOTE' => 'PURCHASE_ORDER',
        'SUPPLIER_BANK_CHANGE' => 'PURCHASE_ORDER',

        // Supplier Billing & AP Disbursement
        'SUPPLIER_BILL' => 'SUPPLIER_BILL',
        'SUPPLIER_BILL_VERIFY' => 'SUPPLIER_BILL',
        'AP_SETTLEMENT' => 'SUPPLIER_BILL',

        // B2B Sales & AR Credit Control
        'B2B_SALES' => 'B2B_SALES',
        'SO' => 'B2B_SALES',
        'SALES_ORDER' => 'B2B_SALES',
        'SALES_INVOICE' => 'B2B_SALES',
        'AR_VERIFICATION' => 'B2B_SALES',
        'CREDIT_NOTE' => 'B2B_SALES',
        'CUSTOMER_CREDIT_LIMIT' => 'B2B_SALES',

        // POS & Cash Drawer Variance
        'POS_VOID' => 'POS_VOID',
        'POS_REFUND' => 'POS_VOID',
        'POS_COVER_SHIFT_VARIANCE' => 'POS_VOID',
        'POS_SYNC_FAILED_COVER_SHIFT' => 'POS_VOID',
        'POS_QUARANTINE_RECONCILE' => 'POS_VOID',

        // Inventory & Stock Control
        'STOCK_ADJUSTMENT' => 'STOCK_ADJUSTMENT',
        'STOCK_OPNAME' => 'STOCK_ADJUSTMENT',
        'BRANCH_TRANSFER' => 'STOCK_ADJUSTMENT',

        // Finance, Period Control & Payroll
        'FINANCE_JOURNAL' => 'FINANCE_JOURNAL',
        'MANUAL_JOURNAL' => 'FINANCE_JOURNAL',
        'OPENING_BALANCE' => 'FINANCE_JOURNAL',
        'BANK_RECONCILIATION_ADJ' => 'FINANCE_JOURNAL',
        'PERIOD_LOCK' => 'FINANCE_JOURNAL',
        'PERIOD_REOPEN' => 'FINANCE_JOURNAL',
        'SHORTAGE_CLAIM_WRITE_OFF' => 'FINANCE_JOURNAL',
        'PAYROLL_FINAL' => 'FINANCE_JOURNAL',

        // Outbound Customer Cash/Bank Refunds
        'CUSTOMER_REFUND' => 'CUSTOMER_REFUND',

        // Projects, Timesheets & Fixed Assets
        'PROJECTS_ASSETS' => 'PROJECTS_ASSETS',
        'PROJECT_MILESTONE_BILLING' => 'PROJECTS_ASSETS',
        'PROJECT_TIMESHEET' => 'PROJECTS_ASSETS',
        'ASSET_MAINTENANCE' => 'PROJECTS_ASSETS',
        'ASSET_DEPRECIATION' => 'PROJECTS_ASSETS',
        'ASSET_DISPOSAL' => 'PROJECTS_ASSETS',
    ];

    /**
     * High-risk or zero-amount subject types prohibited from Batch/Bulk Approval.
     *
     * @var array<string, string>
     */
    public const BULK_APPROVE_EXCLUDED_SUBJECT_TYPES = [
        'PAYROLL_FINAL' => 'Payroll final items require individual review.',
        'PERIOD_REOPEN' => 'Accounting period reopen requests require individual review.',
        'PERIOD_LOCK' => 'Accounting period lock requests require individual review.',
        'OPENING_BALANCE' => 'Opening balance submissions require individual review.',
        'CUSTOMER_REFUND' => 'Customer credit refunds require individual review.',
        'SUPPLIER_BANK_CHANGE' => 'Supplier bank account changes require individual review.',
        'CUSTOMER_CREDIT_LIMIT' => 'Customer credit limit overrides require individual review.',
        'ASSET_DISPOSAL' => 'Fixed asset disposals require individual review.',
        'AP_SETTLEMENT' => 'AP cash/bank settlements require individual review.',
        'SHORTAGE_CLAIM_WRITE_OFF' => 'Shortage claim write-offs require individual review.',
    ];

    /**
     * Subject types that require explicit `grant_bank_settlement` authority when decided by a Deputy.
     *
     * @var list<string>
     */
    public const DEPUTY_BANK_SETTLEMENT_SUBJECT_TYPES = [
        'AP_SETTLEMENT',
        'CUSTOMER_REFUND',
        'SUPPLIER_BANK_CHANGE',
    ];

    /** @var array<string, string> */
    private const SCOPE_SUMMARIES = [
        'PURCHASE_ORDER' => 'Purchase Order (PO), Purchase Requisition, Debit Note, Perubahan Bank Supplier',
        'SUPPLIER_BILL' => 'Tagihan Supplier, Verifikasi 3-Way Match, Pembayaran AP',
        'B2B_SALES' => 'Sales Order (SO), Sales Invoice, Verifikasi AR, Credit Note, Limit Kredit',
        'POS_VOID' => 'POS Void, POS Refund, Selisih Cover Shift, Rekonsiliasi Karantina POS',
        'STOCK_ADJUSTMENT' => 'Stock Adjustment, Stock Opname, Transfer Stok Cabang',
        'FINANCE_JOURNAL' => 'Jurnal Manual, Saldo Awal, Rekonsiliasi Bank, Lock/Reopen Periode, Write-off, Payroll',
        'CUSTOMER_REFUND' => 'Pengembalian Dana / Refund Pelanggan',
        'PROJECTS_ASSETS' => 'Milestone Billing, Timesheet Proyek, Maintenance, Depresiasi & Disposal Aset',
    ];

    public static function ruleTypeForSubject(string $subjectType): string
    {
        $normalized = strtoupper(trim($subjectType));

        return self::SUBJECT_TO_RULE_MAP[$normalized] ?? $normalized;
    }

    /**
     * Returns all subject_type strings governed by the given canonical rule type.
     *
     * @return list<string>
     */
    public static function subjectTypesForRule(string $ruleTransactionType): array
    {
        $canonical = strtoupper(trim($ruleTransactionType));
        $subjects = [$canonical];

        foreach (self::SUBJECT_TO_RULE_MAP as $subject => $mappedRule) {
            if ($mappedRule === $canonical && ! in_array($subject, $subjects, true)) {
                $subjects[] = $subject;
            }
        }

        return $subjects;
    }

    public static function governedScopeSummary(string $ruleTransactionType): string
    {
        $canonical = strtoupper(trim($ruleTransactionType));

        return self::SCOPE_SUMMARIES[$canonical] ?? $canonical;
    }

    /**
     * @return list<string>
     */
    public static function bulkExcludedSubjectTypes(): array
    {
        return array_keys(self::BULK_APPROVE_EXCLUDED_SUBJECT_TYPES);
    }

    public static function bulkExclusionReason(string $subjectType): ?string
    {
        $normalized = strtoupper(trim($subjectType));

        return self::BULK_APPROVE_EXCLUDED_SUBJECT_TYPES[$normalized] ?? null;
    }

    public static function requiresDeputyBankSettlementGrant(string $subjectType): bool
    {
        return in_array(strtoupper(trim($subjectType)), self::DEPUTY_BANK_SETTLEMENT_SUBJECT_TYPES, true);
    }
}
