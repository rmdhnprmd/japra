import type { ModuleItem } from "./types";

export const MODULES_SECTION = {
  title: "Six modules. One unified ledger.",
  intro:
    "Finance, sales, purchasing, inventory, POS, and payroll run on a single live ledger.",
};

/** §3.6 Core PRD operational modules. */
export const MODULES: ModuleItem[] = [
  {
    code: "MOD_01",
    title: "Finance & Automated Ledger",
    body: "Post every sale, supplier bill, and payroll run straight to balanced double-entry journals. Reconcile cash and lock closed periods.",
    metric: "100% DEBIT = CREDIT · PERIOD LOCK",
    tint: "lavender",
    imageAlt:
      "Finance and automated double-entry ledger workspace mockup showing balanced journal entries and closed period lock",
    slotLabel: "FINANCE MOCKUP · 16:10",
  },
  {
    code: "MOD_02",
    title: "Sales & Billing",
    body: "Convert quotes into sales orders, lock stock on confirmation, and issue customer invoices. Track credit limits and returns per branch.",
    metric: "QUOTES · ORDERS · INVOICES · CREDIT NOTES",
    tint: "sky",
    imageAlt:
      "Sales and billing workspace mockup showing quotation pipeline, confirmed sales orders, and customer invoices",
    slotLabel: "SALES MOCKUP · 16:10",
  },
  {
    code: "MOD_03",
    title: "Purchasing & 3-Way Match",
    body: "Raise purchase orders, verify warehouse receipts, and match supplier bills before payment. Route high-value bills through tiered approvals.",
    metric: "PO · GRN · 3-WAY MATCH",
    tint: "peach",
    imageAlt:
      "Purchasing and three-way match workspace mockup comparing purchase order, goods receipt, and supplier invoice",
    slotLabel: "PURCHASING MOCKUP · 16:10",
  },
  {
    code: "MOD_04",
    title: "Inventory & Branch COGS",
    body: "Track SKU balances across branches, run timestamped stock opnames, and authorize inter-branch transfers. Compute PSAK 202 moving-average COGS per branch.",
    metric: "PSAK 202 MOVING AVERAGE · STOCK LOCK",
    tint: "mint",
    imageAlt:
      "Inventory and branch COGS workspace mockup showing warehouse stock levels, opname counts, and moving-average valuation",
    slotLabel: "INVENTORY MOCKUP · 16:10",
  },
  {
    code: "MOD_05",
    title: "Point of Sale & Offline Sync",
    body: "Scan barcodes and close shifts in under ten milliseconds. Keep selling offline for 72 hours, then sync without duplicate charges.",
    metric: "< 10 MS CART · 72H OFFLINE",
    tint: "mint",
    imageAlt:
      "Point of Sale cashier terminal mockup with barcode cart, offline sync badge, and end-of-shift Z-Report",
    slotLabel: "POS TERMINAL MOCKUP · 16:10",
  },
  {
    code: "MOD_06",
    title: "HR, Payroll & Governance",
    body: "Schedule branch shifts, calculate PPh 21 and BPJS payroll, and isolate salary data by role. Enforce 24 separation-of-duties rules on every action.",
    metric: "PPH 21 & BPJS · 24 SOD RULES",
    tint: "lavender",
    imageAlt:
      "HR, payroll, and governance workspace mockup showing branch shift roster, PPh 21 run, and separation-of-duties controls",
    slotLabel: "HR & PAYROLL MOCKUP · 16:10",
  },
];

