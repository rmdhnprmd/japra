import type { DdnsNavIcon, DdnsNavItem, SidebarStatusCard } from "./types";

export interface RoleAccentRule {
  role: string;
  label: string;
  colorVar: string;
}

export interface NavPermissionContext {
  isTa: boolean;
  isBranchManager: boolean;
  hasInventoryModule: boolean;
  hasAnyPerm: (...codes: readonly string[]) => boolean;
}

export interface OperationSubNavDef {
  key: string;
  label: string;
  href: string;
  permCodes: readonly string[];
  requiresBranchTransfer?: boolean;
  requiresInventoryModule?: boolean;
  customPredicate?: (nav: NavPermissionContext) => boolean;
}

export interface OperationNavDef {
  key: string;
  label: string;
  href: string;
  icon: DdnsNavIcon;
  permCodes: readonly string[];
  badge?: DdnsNavItem["badge"];
  implemented?: boolean;
  requiresInventoryModule?: boolean;
  children?: readonly OperationSubNavDef[];
}

export interface PosSubNavDef {
  key: string;
  label: string;
  href: string;
  showFor: "ALL" | "BM_OR_ACTING" | "SUPERVISORY";
}

export interface AddonNavDef {
  moduleKey: string;
  navKey: string;
  label: string;
  icon: DdnsNavIcon;
  permCodes: readonly string[];
  allowedOnBasic: boolean;
}

/**
 * Canonical role accent priority table mapped to tokens.css (PRD 08 & Gate 3).
 * CO_ADMIN is checked before TENANT_ADMIN to preserve exact precedence when both exist.
 */
export const ROLE_ACCENT_RULES: readonly RoleAccentRule[] = [
  { role: "CO_ADMIN", label: "Co-Admin", colorVar: "var(--role-tenant-admin)" },
  { role: "TENANT_ADMIN", label: "Tenant Admin", colorVar: "var(--role-tenant-admin)" },
  { role: "BRANCH_MANAGER", label: "Branch Manager", colorVar: "var(--role-branch-manager)" },
  { role: "ACCOUNTANT", label: "Branch Accountant", colorVar: "var(--role-accountant)" },
  { role: "WAREHOUSE_STAFF", label: "Warehouse Staff", colorVar: "var(--role-warehouse)" },
  { role: "PURCHASING", label: "Purchasing Staff", colorVar: "var(--role-purchasing)" },
  { role: "SALES_STAFF", label: "Sales Staff", colorVar: "var(--role-sales)" },
  { role: "HR_PAYROLL", label: "HR & Payroll", colorVar: "var(--role-hr)" },
  { role: "PROJECT_STAFF", label: "Project Staff", colorVar: "var(--role-project)" },
  { role: "CASHIER", label: "POS Cashier", colorVar: "var(--role-pos-cashier)" },
];

export const DEFAULT_ROLE_ACCENT = {
  label: "Workspace Member",
  colorVar: "var(--accent)",
} as const;

export const RECOVERY_NAV_ITEMS: readonly DdnsNavItem[] = [
  { key: "billing", label: "Billing & Restore", href: "/workspace/billing", icon: "billing", implemented: true },
  { key: "units", label: "Units & Branches", href: "/workspace/units", icon: "units", implemented: true },
  { key: "pos-recovery", label: "POS Backup & Quarantine", href: "/pos?tab=quarantine", icon: "pos", implemented: true },
  { key: "security", label: "Account Security", href: "/profile/security", icon: "settings", implemented: true },
];

export const OPERATION_NAV_DEFS: readonly OperationNavDef[] = [
  { key: "dashboard", label: "Dashboard", href: "/dashboard", icon: "dashboard", permCodes: ["dashboard.view"], implemented: true },
  {
    key: "sales",
    label: "Sales",
    href: "/sales/orders",
    icon: "sales",
    permCodes: ["sales.view", "sales.create_order", "sales.create_invoice", "sales.verify_ar"],
    implemented: true,
    children: [
      { key: "sales-quotations", label: "Quotations", href: "/sales/quotations", permCodes: ["sales.view", "sales.create_order"] },
      { key: "sales-orders", label: "Sales Orders", href: "/sales/orders", permCodes: ["sales.view", "sales.create_order"] },
      {
        key: "sales-invoices",
        label: "Invoices",
        href: "/sales/invoices",
        permCodes: ["sales.create_invoice", "sales.verify_ar"],
        // Hidden from pure Sales Staff for SoD; Branch Manager keeps fallback view/access (PRD 02 §5.4.1)
        customPredicate: (nav) =>
          nav.isTa ||
          nav.hasAnyPerm("sales.create_invoice", "sales.verify_ar") ||
          (nav.isBranchManager && nav.hasAnyPerm("sales.view")),
      },
      {
        key: "sales-receipts",
        label: "Receipts",
        href: "/sales/receipts",
        permCodes: ["sales.create_invoice", "sales.verify_ar"],
        customPredicate: (nav) =>
          nav.isTa ||
          nav.hasAnyPerm("sales.create_invoice", "sales.verify_ar") ||
          (nav.isBranchManager && nav.hasAnyPerm("sales.view")),
      },
      { key: "sales-credit-notes", label: "Credit Notes", href: "/sales/credit-notes", permCodes: ["sales.view", "sales.create_order", "sales.create_invoice", "sales.verify_ar"] },
      { key: "sales-customers", label: "Customers", href: "/sales/customers", permCodes: ["sales.view", "sales.create_order", "sales.create_invoice", "sales.verify_ar"] },
      { key: "sales-price-lists", label: "Price Lists", href: "/sales/price-lists", permCodes: ["sales.view", "sales.create_order", "sales.create_invoice"] },
    ],
  },
  {
    key: "purchasing",
    label: "Purchasing",
    href: "/purchasing/orders",
    icon: "purchasing",
    permCodes: ["purchasing.view", "purchasing.create_po", "purchasing.receive_grn", "purchasing.verify_3way"],
    implemented: true,
    children: [
      { key: "purchasing-requisitions", label: "Requisitions", href: "/purchasing/requisitions", permCodes: ["purchasing.view", "purchasing.create_po", "purchasing.verify_3way"] },
      { key: "purchasing-rfqs", label: "RFQs & Quotes", href: "/purchasing/rfqs", permCodes: ["purchasing.view", "purchasing.create_po", "purchasing.verify_3way"] },
      { key: "purchasing-orders", label: "Purchase Orders", href: "/purchasing/orders", permCodes: ["purchasing.view", "purchasing.create_po", "purchasing.verify_3way"] },
      {
        key: "purchasing-grn",
        label: "Goods Received",
        href: "/purchasing/grn",
        // Hidden from Purchasing Staff (SoD) and hidden in non-inventory units like Services/Agency
        permCodes: ["purchasing.receive_grn", "purchasing.verify_3way"],
        requiresInventoryModule: true,
      },
      { key: "purchasing-bills", label: "Supplier Bills", href: "/purchasing/bills", permCodes: ["purchasing.view", "purchasing.create_po", "purchasing.verify_3way"] },
      {
        key: "purchasing-payments",
        label: "AP Payments",
        href: "/purchasing/payments",
        permCodes: ["purchasing.view", "purchasing.create_po", "purchasing.verify_3way", "purchasing.pay_bill", "finance.view", "finance.pay_disbursement"],
      },
      {
        key: "purchasing-debit-notes",
        label: "Debit Notes",
        href: "/purchasing/debit-notes",
        permCodes: ["purchasing.view", "purchasing.create_po", "purchasing.receive_grn", "purchasing.verify_3way", "finance.view"],
      },
      {
        key: "purchasing-landed-costs",
        label: "Landed Costs",
        href: "/purchasing/landed-costs",
        permCodes: ["purchasing.view", "purchasing.create_po", "purchasing.receive_grn", "purchasing.verify_3way", "finance.view"],
        requiresInventoryModule: true,
      },
      {
        key: "purchasing-withholding-taxes",
        label: "PPh & Bukti Potong",
        href: "/purchasing/withholding-taxes",
        permCodes: ["purchasing.view", "purchasing.create_po", "purchasing.verify_3way", "purchasing.pay_bill", "finance.view"],
      },
      { key: "purchasing-suppliers", label: "Suppliers", href: "/purchasing/suppliers", permCodes: ["purchasing.view", "purchasing.create_po", "purchasing.verify_3way"] },
    ],
  },
  {
    key: "inventory",
    label: "Inventory",
    href: "/inventory/products",
    icon: "inventory",
    permCodes: ["inventory.view", "inventory.manage_products", "inventory.receive_stock", "inventory.stock_opname", "inventory.branch_transfer"],
    implemented: true,
    requiresInventoryModule: true,
    children: [
      { key: "inventory-products", label: "Products", href: "/inventory/products", permCodes: ["inventory.view", "inventory.manage_products", "inventory.receive_stock", "inventory.stock_opname"] },
      {
        key: "inventory-movements",
        label: "Stock Movements",
        href: "/inventory/movements",
        // Sales & Purchasing only have inventory.view (stock lookup), not movements/opname
        permCodes: ["inventory.manage_products", "inventory.receive_stock", "inventory.dispatch_outbound", "inventory.reconcile_offline"],
      },
      {
        key: "inventory-opnames",
        label: "Stock Opname",
        href: "/inventory/opnames",
        permCodes: ["inventory.stock_opname", "inventory.reconcile_offline"],
      },
      {
        key: "inventory-adjustments",
        label: "Stock Adjustments",
        href: "/inventory/adjustments",
        permCodes: ["inventory.view", "inventory.stock_opname", "inventory.manage_products"],
      },
      {
        key: "inventory-replenishment",
        label: "Replenishment",
        href: "/inventory/replenishment",
        permCodes: ["inventory.view", "inventory.manage_products", "inventory.stock_opname", "purchasing.create_po"],
      },
      {
        key: "inventory-reports",
        label: "Valuation & Aging",
        href: "/inventory/reports",
        permCodes: ["inventory.view", "finance.view"],
      },
      {
        key: "inventory-transfers",
        label: "Branch Transfer",
        href: "/inventory/transfers",
        // Restricted strictly to TA, Branch Manager, Warehouse Staff
        permCodes: ["inventory.branch_transfer"],
        requiresBranchTransfer: true,
      },
      {
        key: "inventory-warehouse",
        label: "Batch, Expiry & Bins",
        href: "/inventory/warehouse",
        permCodes: ["inventory.view", "inventory.manage_products", "inventory.receive_stock", "inventory.stock_opname"],
      },
    ],
  },
  {
    key: "finance",
    label: "Finance",
    href: "/finance/ap",
    icon: "finance",
    permCodes: ["finance.view", "finance.journal_create", "finance.reconcile_bank"],
    implemented: true,
    children: [
      { key: "finance-ap", label: "Accounts Payable", href: "/finance/ap", permCodes: ["finance.view", "finance.journal_create", "finance.reconcile_bank"] },
      { key: "finance-cash-bank", label: "Cash & Bank", href: "/finance/cash-bank", permCodes: ["finance.view", "finance.journal_create", "finance.reconcile_bank"] },
      { key: "finance-journals", label: "Journal Entries", href: "/finance/journals", permCodes: ["finance.view", "finance.journal_create", "finance.reconcile_bank"] },
      { key: "finance-coa", label: "Chart of Accounts", href: "/finance/coa", permCodes: ["finance.view", "finance.journal_create", "finance.reconcile_bank"] },
      { key: "finance-periods", label: "Accounting Periods", href: "/finance/periods", permCodes: ["finance.view", "finance.journal_create", "finance.reconcile_bank"] },
      { key: "finance-reports", label: "Financial Reports", href: "/finance/reports", permCodes: ["finance.view", "finance.journal_create", "finance.reconcile_bank"] },
      { key: "finance-dimensions", label: "Cost Centers & Depts", href: "/finance/dimensions", permCodes: ["finance.view", "finance.journal_create"] },
      { key: "finance-tax-compliance", label: "Tax Compliance (DJP)", href: "/finance/tax-compliance", permCodes: ["finance.view", "finance.export", "finance.reconcile_bank", "finance.journal_create"] },
      { key: "finance-currencies", label: "Multi-Currency & Consolidation", href: "/finance/currencies", permCodes: ["finance.view", "finance.journal_create", "finance.reconcile_bank"] },
    ],
  },
  {
    key: "hr",
    label: "HR & Payroll",
    href: "/hr/staff",
    icon: "hr",
    permCodes: ["hr.view", "hr.manage_staff", "hr.payroll_draft", "hr.payroll_verify", "hr.payroll_disburse"],
    implemented: true,
    children: [
      { key: "hr-staff", label: "Staff & Compensation", href: "/hr/staff", permCodes: ["hr.view", "hr.manage_staff"] },
      { key: "hr-attendance", label: "Attendance", href: "/hr/attendance", permCodes: ["hr.view", "hr.manage_staff"] },
      { key: "hr-shifts", label: "Work Shifts", href: "/hr/shifts", permCodes: ["hr.view", "hr.manage_staff"] },
      { key: "hr-leave", label: "Leave Requests", href: "/hr/leave", permCodes: ["hr.view", "hr.manage_staff"] },
      { key: "hr-payroll", label: "Payroll Runs", href: "/hr/payroll", permCodes: ["hr.payroll_draft", "hr.payroll_verify", "hr.payroll_disburse"] },
      { key: "hr-payroll-settings", label: "Payroll Settings", href: "/hr/payroll/settings", permCodes: ["hr.payroll_draft", "hr.payroll_verify", "hr.payroll_disburse", "hr.manage_staff"] },
    ],
  },
];

// Canonical order per PRD 02 §5.4
export const ADDON_NAV_DEFS: readonly AddonNavDef[] = [
  { moduleKey: "POS", navKey: "pos", label: "Point of Sale", icon: "pos", permCodes: ["pos.view_reports", "pos.manage_shifts", "pos.reconcile_quarantine", "pos.operate_register"], allowedOnBasic: true },
  { moduleKey: "MANUFACTURING_BOM_WO", navKey: "manufacturing", label: "Manufacturing", icon: "manufacturing", permCodes: ["manufacturing.view", "manufacturing.create_wo"], allowedOnBasic: false },
  { moduleKey: "PROJECTS", navKey: "projects", label: "Projects & Timesheets", icon: "projects", permCodes: ["projects.view", "projects.manage"], allowedOnBasic: false },
  { moduleKey: "CRM", navKey: "crm", label: "CRM & Loyalty", icon: "crm", permCodes: ["crm.view", "crm.manage"], allowedOnBasic: false },
  { moduleKey: "ASSET_MAINTENANCE", navKey: "assets", label: "Asset & Maintenance", icon: "assets", permCodes: ["assets.view", "assets.manage", "assets.verify_depreciation"], allowedOnBasic: false },
  { moduleKey: "SALES_CHANNELS", navKey: "channels", label: "Sales Channels", icon: "channels", permCodes: ["sales_channels.view", "sales_channels.manage", "sales_channels.reconcile_settlement"], allowedOnBasic: false },
];

export const POS_SUB_NAV_DEFS: readonly PosSubNavDef[] = [
  { key: "pos-orders", label: "Closing & Z-Reports", href: "/pos?tab=orders", showFor: "ALL" },
  { key: "pos-sync", label: "Sync Resolution Center", href: "/pos?tab=sync", showFor: "ALL" },
  { key: "pos-quarantine", label: "Quarantined Batches", href: "/pos?tab=quarantine", showFor: "ALL" },
  { key: "pos-anomalies", label: "Void, Refund & Anomaly", href: "/pos?tab=anomalies", showFor: "BM_OR_ACTING" },
  { key: "pos-devices", label: "Terminals & Cover Shift", href: "/pos", showFor: "BM_OR_ACTING" },
];

export const WORKSPACE_NAV_ITEMS: readonly DdnsNavItem[] = [
  { key: "units", label: "Units & Branches", href: "/workspace/units", icon: "units", implemented: true },
  { key: "members", label: "Members", href: "/workspace/members", icon: "members", implemented: true },
  { key: "roles", label: "Roles & Permissions", href: "/workspace/roles", icon: "roles", implemented: true },
  { key: "controls", label: "Controls & SoD", href: "/workspace/controls", icon: "controls", implemented: true },
  { key: "billing", label: "Billing", href: "/workspace/billing", icon: "billing", implemented: true },
  { key: "audit", label: "Activity Log", href: "/workspace/activity-log", icon: "audit", implemented: true },
];

export const STATIC_SIDEBAR_STATUS_CARDS: Readonly<Record<string, SidebarStatusCard>> = {
  HARD_SUSPENDED: {
    tone: "hard_suspended",
    title: "Account hard-suspended",
    subtitle: "Operational access paused. Restore billing to unlock all branches.",
    ctaLabel: "Pay to restore",
    ctaHref: "/workspace/billing",
  },
  SUSPENDED_READ_ONLY: {
    tone: "suspended",
    title: "Subscription suspended",
    subtitle: "View and export only. Approvals and mutations are disabled.",
    ctaLabel: "Choose a plan",
    ctaHref: "/workspace/billing",
  },
  GRACE_PERIOD: {
    tone: "grace",
    title: "Payment overdue / Grace Period",
    subtitle: "Settle your invoice before the workspace shifts to Read-Only.",
    ctaLabel: "Pay now",
    ctaHref: "/workspace/billing",
  },
};
