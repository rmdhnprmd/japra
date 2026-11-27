<?php

declare(strict_types=1);

namespace App\Services\Rbac;

use App\Models\User;

/**
 * Single Source of Truth for JapraERP canonical permissions, 9 SoD Task Markers,
 * and built-in role default permission matrices (PRD 02 §5.2, PRD 07 §6.10, PRD 14 §2).
 */
final class PermissionCatalog
{
    /** @var list<string> */
    public const TASK_MARKERS = [
        'Create',
        'Receive',
        'Verify',
        'Approve',
        'Pay',
        'Reconcile',
        'View',
        'Configure',
        'Export',
    ];

    /**
     * Canonical permission definitions across core ERP, add-ons, workspace, and system.
     *
     * @return list<array{code: string, module: string, task_marker: string, label: string, is_tenant_exclusive: bool}>
     */
    public static function definitions(): array
    {
        return [
            // Approvals
            ['code' => 'approvals.view', 'module' => 'approvals', 'task_marker' => 'View', 'label' => 'View Approval Inbox & History', 'is_tenant_exclusive' => false],
            ['code' => 'approvals.approve_level1', 'module' => 'approvals', 'task_marker' => 'Approve', 'label' => 'Approve Branch Transactions (Level 1)', 'is_tenant_exclusive' => false],
            ['code' => 'approvals.approve_executive', 'module' => 'approvals', 'task_marker' => 'Approve', 'label' => 'Approve Escalated Executive Decisions', 'is_tenant_exclusive' => true],
            ['code' => 'approvals.payroll_final', 'module' => 'approvals', 'task_marker' => 'Approve', 'label' => 'Final Payroll Approval', 'is_tenant_exclusive' => true],

            // Dashboard
            ['code' => 'dashboard.view', 'module' => 'dashboard', 'task_marker' => 'View', 'label' => 'View Role Dashboard', 'is_tenant_exclusive' => false],
            ['code' => 'dashboard.export', 'module' => 'dashboard', 'task_marker' => 'Export', 'label' => 'Export Dashboard Reports', 'is_tenant_exclusive' => false],

            // Sales
            ['code' => 'sales.view', 'module' => 'sales', 'task_marker' => 'View', 'label' => 'View Sales & Customers', 'is_tenant_exclusive' => false],
            ['code' => 'sales.create_order', 'module' => 'sales', 'task_marker' => 'Create', 'label' => 'Create Quotations, Sales Orders & Credit Note Drafts', 'is_tenant_exclusive' => false],
            ['code' => 'sales.create_invoice', 'module' => 'sales', 'task_marker' => 'Create', 'label' => 'Issue Commercial Sales Invoices', 'is_tenant_exclusive' => false],
            ['code' => 'sales.verify_ar', 'module' => 'sales', 'task_marker' => 'Verify', 'label' => 'Verify AR Settlements', 'is_tenant_exclusive' => false],
            ['code' => 'sales.export', 'module' => 'sales', 'task_marker' => 'Export', 'label' => 'Export Sales Reports', 'is_tenant_exclusive' => false],

            // Purchasing
            ['code' => 'purchasing.view', 'module' => 'purchasing', 'task_marker' => 'View', 'label' => 'View Purchase Orders & Suppliers', 'is_tenant_exclusive' => false],
            ['code' => 'purchasing.create_po', 'module' => 'purchasing', 'task_marker' => 'Create', 'label' => 'Create Purchase Orders & Supplier Bill Drafts', 'is_tenant_exclusive' => false],
            ['code' => 'purchasing.receive_grn', 'module' => 'purchasing', 'task_marker' => 'Receive', 'label' => 'Record Physical Goods Received (GRN)', 'is_tenant_exclusive' => false],
            ['code' => 'purchasing.verify_3way', 'module' => 'purchasing', 'task_marker' => 'Verify', 'label' => 'Verify 3-Way Match Supplier Bills', 'is_tenant_exclusive' => false],
            ['code' => 'purchasing.pay_bill', 'module' => 'purchasing', 'task_marker' => 'Pay', 'label' => 'Disburse Supplier Bill Payments', 'is_tenant_exclusive' => false],
            ['code' => 'purchasing.export', 'module' => 'purchasing', 'task_marker' => 'Export', 'label' => 'Export Purchasing Reports', 'is_tenant_exclusive' => false],

            // Inventory
            ['code' => 'inventory.view', 'module' => 'inventory', 'task_marker' => 'View', 'label' => 'View Stock Balances & Movements', 'is_tenant_exclusive' => false],
            ['code' => 'inventory.manage_products', 'module' => 'inventory', 'task_marker' => 'Configure', 'label' => 'Manage Products & Multi-UoM Catalog', 'is_tenant_exclusive' => false],
            ['code' => 'inventory.receive_stock', 'module' => 'inventory', 'task_marker' => 'Receive', 'label' => 'Receive Inbound Stock & Returns', 'is_tenant_exclusive' => false],
            ['code' => 'inventory.dispatch_outbound', 'module' => 'inventory', 'task_marker' => 'Create', 'label' => 'Dispatch Outbound Delivery Orders', 'is_tenant_exclusive' => false],
            ['code' => 'inventory.stock_opname', 'module' => 'inventory', 'task_marker' => 'Create', 'label' => 'Conduct Physical Stock Opname', 'is_tenant_exclusive' => false],
            ['code' => 'inventory.branch_transfer', 'module' => 'inventory', 'task_marker' => 'Create', 'label' => 'Initiate & Receive Branch Transfers', 'is_tenant_exclusive' => false],
            ['code' => 'inventory.reconcile_offline', 'module' => 'inventory', 'task_marker' => 'Reconcile', 'label' => 'Reconcile Concurrent Offline Sales During Opname', 'is_tenant_exclusive' => false],
            ['code' => 'inventory.export', 'module' => 'inventory', 'task_marker' => 'Export', 'label' => 'Export Inventory & Valuation Reports', 'is_tenant_exclusive' => false],

            // Finance
            ['code' => 'finance.view', 'module' => 'finance', 'task_marker' => 'View', 'label' => 'View Ledgers, COA & Financial Reports', 'is_tenant_exclusive' => false],
            ['code' => 'finance.journal_create', 'module' => 'finance', 'task_marker' => 'Create', 'label' => 'Post Manual Journals & Opening Balances', 'is_tenant_exclusive' => false],
            ['code' => 'finance.reconcile_bank', 'module' => 'finance', 'task_marker' => 'Reconcile', 'label' => 'Reconcile Cash, Bank & Tax Filings', 'is_tenant_exclusive' => false],
            ['code' => 'finance.pay_disbursement', 'module' => 'finance', 'task_marker' => 'Pay', 'label' => 'Record Cash & Bank Disbursements', 'is_tenant_exclusive' => false],
            ['code' => 'finance.period_lock', 'module' => 'finance', 'task_marker' => 'Configure', 'label' => 'Lock Accounting Periods', 'is_tenant_exclusive' => false],
            ['code' => 'finance.export', 'module' => 'finance', 'task_marker' => 'Export', 'label' => 'Export Financial Statements & Tax Data', 'is_tenant_exclusive' => false],

            // HR & Payroll
            ['code' => 'hr.view', 'module' => 'hr_payroll', 'task_marker' => 'View', 'label' => 'View Branch Staff, Shifts & Attendance', 'is_tenant_exclusive' => false],
            ['code' => 'hr.manage_staff', 'module' => 'hr_payroll', 'task_marker' => 'Configure', 'label' => 'Manage Attendance, Shifts & Leave', 'is_tenant_exclusive' => false],
            ['code' => 'hr.payroll_draft', 'module' => 'hr_payroll', 'task_marker' => 'Create', 'label' => 'Prepare Payroll Batch Drafts', 'is_tenant_exclusive' => false],
            ['code' => 'hr.payroll_verify', 'module' => 'hr_payroll', 'task_marker' => 'Verify', 'label' => 'Verify Payroll Calculations & Deductions', 'is_tenant_exclusive' => false],
            ['code' => 'hr.payroll_disburse', 'module' => 'hr_payroll', 'task_marker' => 'Pay', 'label' => 'Disburse Approved Payroll Batches', 'is_tenant_exclusive' => true],
            ['code' => 'hr.export', 'module' => 'hr_payroll', 'task_marker' => 'Export', 'label' => 'Export HR & Payroll Reports', 'is_tenant_exclusive' => false],

            // Point of Sale
            ['code' => 'pos.operate_register', 'module' => 'pos', 'task_marker' => 'Create', 'label' => 'Operate POS Cashier Register', 'is_tenant_exclusive' => false],
            ['code' => 'pos.view_reports', 'module' => 'pos', 'task_marker' => 'View', 'label' => 'View POS Z-Reports & Sync Status', 'is_tenant_exclusive' => false],
            ['code' => 'pos.manage_shifts', 'module' => 'pos', 'task_marker' => 'Approve', 'label' => 'Force Close Shifts, Cover Shift & Void Overrides', 'is_tenant_exclusive' => false],
            ['code' => 'pos.reconcile_quarantine', 'module' => 'pos', 'task_marker' => 'Reconcile', 'label' => 'Reconcile Quarantined Offline Batches', 'is_tenant_exclusive' => false],

            // Add-on Modules
            ['code' => 'manufacturing.view', 'module' => 'manufacturing', 'task_marker' => 'View', 'label' => 'View BOM & Work Orders', 'is_tenant_exclusive' => false],
            ['code' => 'manufacturing.create_wo', 'module' => 'manufacturing', 'task_marker' => 'Create', 'label' => 'Manage Manufacturing Work Orders', 'is_tenant_exclusive' => false],
            ['code' => 'projects.view', 'module' => 'projects', 'task_marker' => 'View', 'label' => 'View Projects & Timesheets', 'is_tenant_exclusive' => false],
            ['code' => 'projects.manage', 'module' => 'projects', 'task_marker' => 'Create', 'label' => 'Manage Projects, Milestones & Billable Timesheets', 'is_tenant_exclusive' => false],
            ['code' => 'crm.view', 'module' => 'crm', 'task_marker' => 'View', 'label' => 'View CRM Leads & Loyalty Points', 'is_tenant_exclusive' => false],
            ['code' => 'crm.manage', 'module' => 'crm', 'task_marker' => 'Create', 'label' => 'Manage CRM Leads, Vouchers & Loyalty', 'is_tenant_exclusive' => false],
            ['code' => 'assets.view', 'module' => 'assets', 'task_marker' => 'View', 'label' => 'View Fixed Assets & Maintenance Schedules', 'is_tenant_exclusive' => false],
            ['code' => 'assets.manage', 'module' => 'assets', 'task_marker' => 'Create', 'label' => 'Manage Physical Assets & Maintenance', 'is_tenant_exclusive' => false],
            ['code' => 'assets.verify_depreciation', 'module' => 'assets', 'task_marker' => 'Verify', 'label' => 'Verify Asset Depreciation Entries', 'is_tenant_exclusive' => false],
            ['code' => 'sales_channels.view', 'module' => 'sales_channels', 'task_marker' => 'View', 'label' => 'View Marketplace Channels & Orders', 'is_tenant_exclusive' => false],
            ['code' => 'sales_channels.manage', 'module' => 'sales_channels', 'task_marker' => 'Create', 'label' => 'Manage Marketplace Orders & SKU Mapping', 'is_tenant_exclusive' => false],
            ['code' => 'sales_channels.reconcile_settlement', 'module' => 'sales_channels', 'task_marker' => 'Reconcile', 'label' => 'Reconcile Marketplace Payout Settlements', 'is_tenant_exclusive' => false],

            // Workspace & System (Tenant Admin / Co-Admin Exclusive)
            ['code' => 'workspace.units.manage', 'module' => 'workspace', 'task_marker' => 'Configure', 'label' => 'Manage Business Units & Branches', 'is_tenant_exclusive' => true],
            ['code' => 'workspace.members.manage', 'module' => 'workspace', 'task_marker' => 'Configure', 'label' => 'Manage Workspace Members & Deputies', 'is_tenant_exclusive' => true],
            ['code' => 'workspace.roles.manage', 'module' => 'workspace', 'task_marker' => 'Configure', 'label' => 'Manage Roles & Permissions', 'is_tenant_exclusive' => true],
            ['code' => 'workspace.controls.manage', 'module' => 'workspace', 'task_marker' => 'Configure', 'label' => 'Configure SoD Profiles, Limits & Controls', 'is_tenant_exclusive' => true],
            ['code' => 'workspace.billing.manage', 'module' => 'workspace', 'task_marker' => 'Configure', 'label' => 'Manage SaaS Subscription & Billing', 'is_tenant_exclusive' => true],
            ['code' => 'workspace.audit.view', 'module' => 'workspace', 'task_marker' => 'View', 'label' => 'View Immutable Activity Log', 'is_tenant_exclusive' => true],
            ['code' => 'workspace.audit.export', 'module' => 'workspace', 'task_marker' => 'Export', 'label' => 'Export Activity Audit Trail', 'is_tenant_exclusive' => true],
            ['code' => 'system.settings.manage', 'module' => 'system', 'task_marker' => 'Configure', 'label' => 'Manage Company, Tax & Security Settings', 'is_tenant_exclusive' => true],
        ];
    }

    /**
     * @return array<string, array{code: string, module: string, task_marker: string, label: string, is_tenant_exclusive: bool}>
     */
    public static function indexed(): array
    {
        $map = [];
        foreach (self::definitions() as $definition) {
            $map[$definition['code']] = $definition;
        }

        return $map;
    }

    public static function isTenantExclusive(string $permissionCode): bool
    {
        $indexed = self::indexed();

        return (bool) ($indexed[$permissionCode]['is_tenant_exclusive'] ?? true);
    }

    /**
     * Default canonical permission codes bound to each built-in role (PRD 02 §5.2 & PRD 14 §2.1).
     *
     * @return list<string>
     */
    public static function defaultPermissionsForRole(string $roleCode): array
    {
        return match (strtoupper($roleCode)) {
            'TENANT_ADMIN', 'CO_ADMIN' => [
                'approvals.view',
                'approvals.approve_executive',
                'approvals.payroll_final',
                'dashboard.view',
                'dashboard.export',
                'sales.view',
                'purchasing.view',
                'inventory.view',
                'finance.view',
                'hr.view',
                'hr.payroll_disburse',
                'pos.view_reports',
                'pos.reconcile_quarantine',
                'manufacturing.view',
                'projects.view',
                'crm.view',
                'assets.view',
                'sales_channels.view',
                'workspace.units.manage',
                'workspace.members.manage',
                'workspace.roles.manage',
                'workspace.controls.manage',
                'workspace.billing.manage',
                'workspace.audit.view',
                'workspace.audit.export',
                'system.settings.manage',
            ],
            'BRANCH_MANAGER' => [
                'approvals.view',
                'approvals.approve_level1',
                'dashboard.view',
                'dashboard.export',
                'sales.view',
                'sales.create_order',
                'sales.export',
                'purchasing.view',
                'purchasing.create_po',
                'purchasing.receive_grn',
                'purchasing.export',
                'inventory.view',
                'inventory.manage_products',
                'inventory.receive_stock',
                'inventory.dispatch_outbound',
                'inventory.stock_opname',
                'inventory.branch_transfer',
                'inventory.export',
                'finance.view',
                'hr.view',
                'hr.manage_staff',
                'pos.view_reports',
                'pos.manage_shifts',
                'manufacturing.view',
                'manufacturing.create_wo',
                'projects.view',
                'projects.manage',
                'crm.view',
                'crm.manage',
                'assets.view',
                'assets.manage',
                'sales_channels.view',
                'sales_channels.manage',
            ],
            'ACCOUNTANT' => [
                'dashboard.view',
                'dashboard.export',
                'sales.view',
                'sales.create_invoice',
                'sales.verify_ar',
                'sales.export',
                'purchasing.view',
                'purchasing.verify_3way',
                'purchasing.pay_bill',
                'purchasing.export',
                'inventory.view',
                'inventory.reconcile_offline',
                'inventory.export',
                'finance.view',
                'finance.journal_create',
                'finance.reconcile_bank',
                'finance.pay_disbursement',
                'finance.period_lock',
                'finance.export',
                'hr.payroll_verify',
                'pos.view_reports',
                'pos.reconcile_quarantine',
                'manufacturing.view',
                'projects.view',
                'assets.view',
                'assets.verify_depreciation',
                'sales_channels.view',
                'sales_channels.reconcile_settlement',
            ],
            'PURCHASING' => [
                'dashboard.view',
                'purchasing.view',
                'purchasing.create_po',
                'inventory.view',
                'manufacturing.view',
            ],
            'WAREHOUSE_STAFF' => [
                'dashboard.view',
                'purchasing.receive_grn',
                'inventory.view',
                'inventory.manage_products',
                'inventory.receive_stock',
                'inventory.dispatch_outbound',
                'inventory.stock_opname',
                'inventory.branch_transfer',
                'manufacturing.view',
                'assets.view',
                'assets.manage',
            ],
            'HR_PAYROLL' => [
                'dashboard.view',
                'hr.view',
                'hr.manage_staff',
                'hr.payroll_draft',
                'projects.view',
            ],
            'SALES_STAFF' => [
                'dashboard.view',
                'sales.view',
                'sales.create_order',
                'inventory.view',
                'crm.view',
                'crm.manage',
                'sales_channels.view',
                'sales_channels.manage',
            ],
            'PROJECT_STAFF' => [
                'dashboard.view',
                'projects.view',
                'projects.manage',
            ],
            'CASHIER' => [
                'pos.operate_register',
                'crm.view',
            ],
            default => [],
        };
    }

    /**
     * Maps a built-in role code to a concise display prefix for operational documents.
     */
    public static function shortLabelForRoleCode(?string $roleCode): ?string
    {
        if ($roleCode === null || trim($roleCode) === '') {
            return null;
        }

        return match (strtoupper(trim($roleCode))) {
            'TENANT_ADMIN' => 'Owner',
            'CO_ADMIN' => 'Co-Admin',
            'BRANCH_MANAGER' => 'BM',
            'PURCHASING' => 'Purchasing',
            'ACCOUNTANT' => 'Accountant',
            'WAREHOUSE_STAFF' => 'Warehouse',
            'SALES_STAFF' => 'Sales',
            'HR_PAYROLL' => 'HR',
            'PROJECT_STAFF' => 'Project',
            'CASHIER' => 'Cashier',
            default => null,
        };
    }

    /**
     * Resolves a user's highest-priority short role label from assigned RBAC roles.
     */
    public static function primaryShortRoleLabelForUser(?User $user): ?string
    {
        if (! $user instanceof User) {
            return null;
        }

        if (! $user->relationLoaded('roles') && ! $user->exists) {
            return null;
        }

        $roles = $user->roles;
        if ($roles->isEmpty()) {
            return null;
        }

        $priority = [
            'TENANT_ADMIN',
            'CO_ADMIN',
            'BRANCH_MANAGER',
            'PURCHASING',
            'ACCOUNTANT',
            'WAREHOUSE_STAFF',
            'SALES_STAFF',
            'HR_PAYROLL',
            'PROJECT_STAFF',
            'CASHIER',
        ];

        $resolvedByCode = [];
        $fallbackName = null;

        foreach ($roles as $role) {
            $code = strtoupper(trim((string) ($role->code ?? '')));
            $baseCode = strtoupper(trim((string) ($role->base_built_in_code ?? '')));
            $effectiveCode = self::shortLabelForRoleCode($code) !== null ? $code : $baseCode;
            $short = self::shortLabelForRoleCode($effectiveCode);

            if ($short !== null) {
                $resolvedByCode[$effectiveCode] = $short;
            } elseif ($fallbackName === null && trim((string) ($role->name ?? '')) !== '') {
                $fallbackName = trim((string) $role->name);
            }
        }

        foreach ($priority as $code) {
            if (isset($resolvedByCode[$code])) {
                return $resolvedByCode[$code];
            }
        }

        return $fallbackName;
    }

    /**
     * Formats a user's display name as "{Role} - {Name}", falling back cleanly when role or user is absent.
     */
    public static function formatUserDisplayWithRole(?User $user, string $fallbackName): string
    {
        $name = trim((string) ($user?->full_name ?? ''));
        if ($name === '') {
            return $fallbackName;
        }

        $roleLabel = self::primaryShortRoleLabelForUser($user);
        if ($roleLabel === null || $roleLabel === '') {
            return $name;
        }

        $quotedRole = preg_quote($roleLabel, '/');
        $stripped = preg_replace('/^'.$quotedRole.'(?:\s*[-–—:]\s*|\s+)/iu', '', $name);
        $cleanPerson = trim($stripped !== null ? $stripped : $name);

        if (strcasecmp($name, $roleLabel) === 0 || $cleanPerson === '') {
            return $roleLabel;
        }

        return $roleLabel.' - '.$cleanPerson;
    }
}
