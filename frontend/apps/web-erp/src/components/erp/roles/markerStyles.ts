import type { TaskMarker } from "@japra/api-contract";

export const BRANCH_BUILT_IN_OPTIONS = [
  { code: "BRANCH_MANAGER", label: "Branch Manager" },
  { code: "ACCOUNTANT", label: "Branch Accountant" },
  { code: "PURCHASING", label: "Purchasing Staff" },
  { code: "WAREHOUSE_STAFF", label: "Warehouse Staff" },
  { code: "HR_PAYROLL", label: "HR & Payroll" },
  { code: "SALES_STAFF", label: "Sales Staff" },
  { code: "PROJECT_STAFF", label: "Project Staff" },
  { code: "CASHIER", label: "POS Cashier" },
] as const;

export function markerPillClass(marker: TaskMarker): string {
  switch (marker) {
    case "Create":
      return "bg-tint-sky text-[var(--tint-ink-sky)]";
    case "Receive":
      return "bg-tint-mint text-[var(--tint-ink-mint)]";
    case "Verify":
    case "Reconcile":
      return "bg-tint-lavender text-[var(--tint-ink-lavender)]";
    case "Approve":
    case "Pay":
      return "bg-tint-peach text-[var(--tint-ink-peach)]";
    case "Configure":
      return "bg-danger-soft text-danger-ink";
    default:
      return "bg-bg text-muted border border-line";
  }
}
