import type { TaskMarker } from "@japra/api-contract";
import type { ErpStatusBadgeTone } from "@/components/erp/shared/ui/ErpStatusBadge";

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

export function markerBadgeTone(marker: TaskMarker): ErpStatusBadgeTone {
  switch (marker) {
    case "Create":
      return "sky";
    case "Receive":
      return "mint";
    case "Verify":
    case "Reconcile":
      return "lavender";
    case "Approve":
    case "Pay":
      return "peach";
    case "Configure":
      return "danger";
    default:
      return "neutral";
  }
}
