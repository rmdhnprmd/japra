import type { HeroWorkflow } from "./types";

/** Cross-role workflow scenarios rendered in the Hero Motion Visualizer. */
export const HERO_WORKFLOWS = [
  {
    id: "pos-ledger",
    label: "POS → General Ledger",
    coreTag: "<10ms · 72h offline",
    routeSummary: "POS Cashier → Warehouse → Accountant → Branch Mgr",
    activeRoles: ["pos_cashier", "warehouse", "accountant", "branch_manager"],
    primaryRole: "pos_cashier",
    report: {
      docCode: "JOURNAL #POS-884",
      context: "Bandung Branch",
      metric: "Rp 58.000",
      subMetric: "Debit = Credit",
      bars: [42, 68, 56, 86, 62, 92],
      lines: [
        "Deducts stock and posts cash & COGS instantly",
        "Updates PSAK 202 inventory valuation",
      ],
      statusBadge: "Offline queue synced · Zero duplicates",
    },
  },
  {
    id: "procurement-match",
    label: "Procurement & 3-Way Match",
    coreTag: "24 Rules · Multi-Tier",
    routeSummary: "Purchasing → Warehouse → Accountant → Branch Mgr → Tenant Admin",
    activeRoles: [
      "purchasing",
      "warehouse",
      "accountant",
      "branch_manager",
      "tenant_admin",
    ],
    primaryRole: "purchasing",
    report: {
      docCode: "3-WAY MATCH #PO-412",
      context: "Above Threshold",
      metric: "Rp 24.500.000",
      subMetric: "PO = GRN = Bill",
      bars: [54, 48, 78, 64, 90, 74],
      lines: [
        "Matches PO, goods receipt, and supplier bill",
        "Routes tiered approval before payment",
      ],
      statusBadge: "Separation of duties active · AP posted",
    },
  },
  {
    id: "hr-payroll",
    label: "HR & Payroll",
    coreTag: "Salaries masked",
    routeSummary: "HR & Payroll → Accountant → Tenant Admin",
    activeRoles: ["hr", "accountant", "tenant_admin"],
    primaryRole: "hr",
    report: {
      docCode: "PAYROLL #2026-11",
      context: "Multi-Branch",
      metric: "48 Employees",
      subMetric: "PPh 21 & BPJS",
      bars: [60, 72, 66, 82, 76, 88],
      lines: [
        "Computes payroll, PPh 21, and BPJS automatically",
        "Hides salary figures from Branch Managers",
      ],
      statusBadge: "Approved by Tenant Admin",
    },
  },
  {
    id: "sales-ar",
    label: "Sales & Live P&L",
    coreTag: "Stock lock · Live P&L",
    routeSummary: "Sales → Warehouse → Accountant → Branch Mgr",
    activeRoles: ["sales", "warehouse", "accountant", "branch_manager"],
    primaryRole: "sales",
    report: {
      docCode: "INVOICE #INV-907",
      context: "B2B & Channels",
      metric: "Rp 18.250.000",
      subMetric: "34.2% Margin",
      bars: [38, 58, 74, 68, 84, 94],
      lines: [
        "Reserves stock immediately to prevent overselling",
        "Updates receivables and live branch P&L",
      ],
      statusBadge: "Receivables & P&L updated live",
    },
  },
  {
    id: "projects-rls",
    label: "Projects & Audit Trail",
    coreTag: "Tenant isolation · 60m",
    routeSummary: "Projects → HR & Payroll → Accountant → Tenant Admin → Super Admin",
    activeRoles: ["project", "hr", "accountant", "tenant_admin", "super_admin"],
    primaryRole: "project",
    report: {
      docCode: "AUDIT #RLS-10",
      context: "Permanent Trail",
      metric: "24 Control Rules",
      subMetric: "Tenant Isolated",
      bars: [48, 64, 58, 76, 88, 90],
      lines: [
        "Logs project hours to an immutable audit trail",
        "Caps support access at 60-min read-only",
      ],
      statusBadge: "Company data isolation verified",
    },
  },
] satisfies readonly HeroWorkflow[];

