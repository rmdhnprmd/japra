import type { LucideIcon } from "lucide-react";
import {
  Receipt,
  ShoppingCart,
  Boxes,
  BarChart3,
  Users,
  ShieldCheck,
} from "lucide-react";

export interface CoreModule {
  code: string;
  title: string;
  desc: string;
  metric: string;
  href: string;
  icon: LucideIcon;
  accent: string;
}

export interface TimelineItem {
  year: string;
  title: string;
  desc: string;
}

export const MARQUEE_ITEMS: string[] = [
  "DOUBLE-ENTRY GENERAL LEDGER",
  "SUB-10MS POS CHECKOUT ENGINE",
  "MULTI-WAREHOUSE FIFO INVENTORY",
  "CRYPTOGRAPHIC TENANT ISOLATION",
  "REAL-TIME EXECUTIVE BI STREAM",
  "IDEMPOTENT TRANSACTION KERNEL",
  "BRANCH-SCOPED RBAC SECURITY",
  "AUTOMATED TAX & COGS RECONCILIATION",
];

export const CORE_MODULES: CoreModule[] = [
  {
    code: "MOD_01",
    title: "Autonomous Double-Entry Finance",
    desc: "Every invoice, POS receipt, and vendor bill automatically generates balanced Debit & Credit journal entries—eliminating month-end reconciliation bottlenecks.",
    metric: "100% DR = CR Guaranteed",
    href: "/finance",
    icon: Receipt,
    accent: "from-indigo-500/20 to-indigo-500/5 text-indigo-300 border-indigo-500/30",
  },
  {
    code: "MOD_02",
    title: "High-Velocity POS Terminal",
    desc: "Hardware barcode scanner support, instant receipt generation, split tenders, and cryptographic idempotency keys that prevent duplicate customer charges.",
    metric: "< 10ms Commit Latency",
    href: "/dashboard",
    icon: ShoppingCart,
    accent: "from-emerald-500/20 to-emerald-500/5 text-emerald-300 border-emerald-500/30",
  },
  {
    code: "MOD_03",
    title: "Multi-Branch Warehouse & COGS",
    desc: "Real-time SKU reservation across unlimited store branches and distribution hubs, complete with low-stock threshold alerts and automated FIFO/Average costing.",
    metric: "Real-Time Stock Sync",
    href: "/dashboard",
    icon: Boxes,
    accent: "from-sky-500/20 to-sky-500/5 text-sky-300 border-sky-500/30",
  },
  {
    code: "MOD_04",
    title: "Executive Business Intelligence",
    desc: "Live command center tracking gross margin velocity, cashflow runways, top-performing SKUs, and aged receivables without waiting for batch reports.",
    metric: "Live Streaming P&L",
    href: "/dashboard",
    icon: BarChart3,
    accent: "from-amber-500/20 to-amber-500/5 text-amber-300 border-amber-500/30",
  },
  {
    code: "MOD_05",
    title: "Workforce, Attendance & RBAC",
    desc: "Shift attendance tracking, granular role-based permissions per branch, and tamper-evident activity logs for cashiers, warehouse staff, and controllers.",
    metric: "Zero-Trust Access Control",
    href: "/dashboard",
    icon: Users,
    accent: "from-purple-500/20 to-purple-500/5 text-purple-300 border-purple-500/30",
  },
  {
    code: "MOD_06",
    title: "Isolated Multi-Tenant Cloud",
    desc: "Switch seamlessly between subsidiary entities or franchise branches from a single login while maintaining strict database-level Row-Level Security.",
    metric: "AES-256 + PostgreSQL RLS",
    href: "/login",
    icon: ShieldCheck,
    accent: "from-rose-500/20 to-rose-500/5 text-rose-300 border-rose-500/30",
  },
];

export const COMPANY_TIMELINE: TimelineItem[] = [
  {
    year: "FOUNDATION",
    title: "Eliminating Fragmented Spreadsheets",
    desc: "PT Japra Solusi Teknologi was founded by enterprise systems architects to replace brittle spreadsheets and disconnected cashier apps with a single unified ledger.",
  },
  {
    year: "ARCHITECTURE",
    title: "Multi-Tenant ACID Core Engine",
    desc: "Engineered a high-density cloud kernel capable of isolating thousands of retail and distribution branches with zero cross-tenant leakage.",
  },
  {
    year: "PRESENT • v1.6",
    title: "Real-Time Autonomous Operations",
    desc: "Powering end-to-end enterprise resource planning where POS checkouts, warehouse stock, and financial statements synchronize in milliseconds.",
  },
];

