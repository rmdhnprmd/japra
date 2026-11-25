import type { DdnsNavIcon, DdnsNavItem, SidebarStatusCard } from "./types";

export interface RoleAccentRule {
  role: string;
  label: string;
  colorVar: string;
}

export interface OperationNavDef {
  key: string;
  label: string;
  href: string;
  icon: DdnsNavIcon;
  permCodes: readonly string[];
  badge?: DdnsNavItem["badge"];
  implemented?: boolean;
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
  { key: "security", label: "Account Security", href: "/profile/security", icon: "settings", implemented: true },
];

export const OPERATION_NAV_DEFS: readonly OperationNavDef[] = [
  { key: "dashboard", label: "Dashboard", href: "/dashboard", icon: "dashboard", permCodes: ["dashboard.view"], implemented: true },
  { key: "sales", label: "Sales", href: "/sales/orders", icon: "sales", permCodes: ["sales.view", "sales.create_order", "sales.create_invoice", "sales.verify_ar"], implemented: true },
  { key: "purchasing", label: "Purchasing", href: "/purchasing/orders", icon: "purchasing", permCodes: ["purchasing.view", "purchasing.create_po", "purchasing.receive_grn", "purchasing.verify_3way"], implemented: true },
  { key: "inventory", label: "Inventory", href: "/inventory/products", icon: "inventory", permCodes: ["inventory.view", "inventory.manage_products", "inventory.receive_stock", "inventory.stock_opname", "inventory.branch_transfer"], implemented: true },
  { key: "finance", label: "Finance", href: "/finance/ap", icon: "finance", permCodes: ["finance.view", "finance.journal_create", "finance.reconcile_bank"], implemented: true },
  { key: "hr", label: "HR & Payroll", href: "/dashboard#hr", icon: "hr", permCodes: ["hr.view", "hr.manage_staff", "hr.payroll_draft", "hr.payroll_verify"], badge: "Sprint 3+" },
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
