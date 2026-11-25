"use client";

import { useMemo } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { ErpModuleSubNav } from "@/components/erp/shared/ErpModuleSubNav";
import { hasWorkspacePermission } from "@/components/erp/shared/erpPermissions";

export function HrSubNav() {
  const { context } = useWorkspaceContext();

  const tabs = useMemo(() => {
    const isTa = Boolean(context?.user.is_tenant_admin);
    const hasStaffOps = hasWorkspacePermission(context, "hr.view", "hr.manage_staff");
    const hasPayrollPerm = hasWorkspacePermission(
      context,
      "hr.payroll_draft",
      "hr.payroll_verify",
      "hr.payroll_disburse",
    );
    const isBmFallback =
      !isTa &&
      hasWorkspacePermission(context, "hr.manage_staff") &&
      context?.organization.ddns.branch_has_hr_or_accountant === false;

    const items: Array<{ href: string; label: string }> = [];
    if (isTa || hasStaffOps) {
      items.push(
        { href: "/hr/staff", label: "Staff & Compensation" },
        { href: "/hr/attendance", label: "Attendance" },
        { href: "/hr/shifts", label: "Work Shifts" },
        { href: "/hr/leave", label: "Leave Requests" },
      );
    }
    if (isTa || hasPayrollPerm || isBmFallback) {
      items.push({ href: "/hr/payroll", label: "Payroll Runs" });
    }
    return items;
  }, [context]);

  return (
    <ErpModuleSubNav
      variant="pills"
      ariaLabel="HR and Payroll sections"
      tabs={tabs}
    />
  );
}
