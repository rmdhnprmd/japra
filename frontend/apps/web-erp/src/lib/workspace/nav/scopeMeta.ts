import type { WorkspaceContextDto } from "@japra/api-contract";
import type { SelectedScope } from "@/components/erp/WorkspaceContextProvider";
import type { DdnsNavGroup } from "./types";

const TIMEZONE_ABBR: Record<string, string> = {
  "Asia/Jakarta": "WIB",
  "Asia/Makassar": "WITA",
  "Asia/Jayapura": "WIT",
};

export interface ErpScopeMeta {
  scopeLabel: string;
  scopeShortLabel: string;
  timezone: string;
  timezoneAbbr: string;
  unitCount: number;
  branchCount: number;
}

export interface ErpBreadcrumb {
  parentLabel: string;
  currentLabel: string;
}

function formatTimezoneAbbr(tz: string): string {
  return TIMEZONE_ABBR[tz] ?? tz;
}

/**
 * Resolves active workspace scope summary, branch counts, and Indonesian timezone label.
 */
export function resolveScopeMeta(
  context: WorkspaceContextDto,
  selectedScope: SelectedScope,
): ErpScopeMeta {
  const units = context.organization.business_units;
  const unitCount = units.length;
  const branchCount = units.reduce((sum, u) => sum + u.branches.length, 0);
  const defaultTz = context.tenant?.default_timezone ?? "Asia/Jakarta";

  if (selectedScope === "ALL") {
    if (!context.user.is_tenant_admin && !context.deputy && context.user.branch) {
      const tz = context.user.branch.timezone ?? defaultTz;
      return {
        scopeLabel: `${context.user.branch.name} (${context.user.branch.code})`,
        scopeShortLabel: context.user.branch.name,
        timezone: tz,
        timezoneAbbr: formatTimezoneAbbr(tz),
        unitCount,
        branchCount,
      };
    }

    return {
      scopeLabel: `All business units (${unitCount})`,
      scopeShortLabel: "All Units",
      timezone: defaultTz,
      timezoneAbbr: formatTimezoneAbbr(defaultTz),
      unitCount,
      branchCount,
    };
  }

  for (const unit of units) {
    const found = unit.branches.find((b) => b.id === selectedScope);
    if (found) {
      return {
        scopeLabel: `${unit.name} › ${found.name} (${found.code})`,
        scopeShortLabel: found.name,
        timezone: found.timezone,
        timezoneAbbr: formatTimezoneAbbr(found.timezone),
        unitCount,
        branchCount,
      };
    }
  }

  return {
    scopeLabel: `All business units (${unitCount})`,
    scopeShortLabel: "All Units",
    timezone: defaultTz,
    timezoneAbbr: formatTimezoneAbbr(defaultTz),
    unitCount,
    branchCount,
  };
}

/**
 * Derives the topbar breadcrumb trail from resolved DDNS groups and current pathname.
 */
export function resolveErpBreadcrumb(groups: DdnsNavGroup[], pathname: string): ErpBreadcrumb {
  if (pathname === "/profile/security" || pathname.startsWith("/profile/")) {
    return { parentLabel: "Account", currentLabel: "Security & 2FA" };
  }
  if (pathname === "/hr/payroll" || pathname.startsWith("/hr/payroll/")) {
    return { parentLabel: "HR & Payroll", currentLabel: "Payroll Runs" };
  }

  for (const group of groups) {
    for (const item of group.items) {
      if (item.children) {
        const subMatch = item.children.find(
          (sub) => pathname === sub.href || pathname.startsWith(`${sub.href}/`),
        );
        if (subMatch) {
          return { parentLabel: item.label, currentLabel: subMatch.label };
        }
      }

      if (pathname === item.href || (item.href !== "/dashboard" && pathname.startsWith(`${item.href}/`))) {
        return { parentLabel: group.label, currentLabel: item.label };
      }
    }
  }

  return { parentLabel: "Workspace", currentLabel: "Overview" };
}
