import type { ModuleItem } from "./types";

export const MODULES_SECTION = {
  title: "Six modules. One unified ledger.",
  intro:
    "POS, warehouse, accounting, executive BI, HR, and security—all connected to the same books.",
};

/** §3.6 Core modules. */
export const MODULES: ModuleItem[] = [
  {
    code: "MOD_01",
    title: "Finance & Automated Ledger",
    body: "Post every sales invoice, supplier bill, and POS receipt straight into balanced double-entry journals.",
    metric: "100% Debit = Credit",
    tint: "lavender",
    featured: true,
  },
  {
    code: "MOD_02",
    title: "High-Speed POS Terminal",
    body: "Run checkout with barcode scanning, shift controls, and up to 72 hours of offline continuity.",
    metric: "< 10 ms cart · ≤ 50 ms p95 local · 72h offline",
    tint: "mint",
  },
  {
    code: "MOD_03",
    title: "Multi-Branch Warehouse & COGS",
    body: "Manage stock across warehouses, compute PSAK 202 moving-average COGS per branch, and enforce 3-way matching.",
    metric: "PSAK 202 Compliant",
    tint: "peach",
  },
  {
    code: "MOD_04",
    title: "Real-Time Executive Dashboard",
    body: "Track gross margin, cash flow, and receivables aging across every branch without waiting for month-end close.",
    metric: "Live P&L Visibility",
    tint: "sky",
    featured: true,
  },
  {
    code: "MOD_05",
    title: "HR, Shifts & Access Control",
    body: "Manage shift attendance, scope permissions per branch, and lock every action in a permanent audit log.",
    metric: "Role-Based Controls",
    tint: "lavender",
  },
  {
    code: "MOD_06",
    title: "Multi-Tenant Cloud Security",
    body: "Operate from one secure portal with branch-bound access and strict data isolation per company.",
    metric: "Per-Company Isolation",
    tint: "mint",
  },
];

