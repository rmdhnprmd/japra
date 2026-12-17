import type { WorkspaceContextDto } from "@japra/api-contract";
import type { SelectedScope } from "@/components/erp/WorkspaceContextProvider";
import type { DdnsNavGroup, DdnsNavSubItem } from "./types";

const TIMEZONE_ABBR: Record<string, string> = {
  "Asia/Jakarta": "WIB",
  "Asia/Makassar": "WITA",
  "Asia/Jayapura": "WIT",
};

export interface ErpScopeMeta {
  scopeLabel: string;
  scopeShortLabel: string;
  unitName: string | null;
  branchName: string | null;
  timezone: string;
  timezoneAbbr: string;
  unitCount: number;
  branchCount: number;
}

export interface ErpBreadcrumb {
  parentLabel: string;
  parentHref?: string;
  currentLabel: string;
  leafLabel?: string;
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
      const parentUnit = units.find((u) => u.id === context.user.branch?.business_unit_id) ?? units[0];
      return {
        scopeLabel: `${context.user.branch.name} (${context.user.branch.code})`,
        scopeShortLabel: context.user.branch.name,
        unitName: parentUnit?.name ?? null,
        branchName: context.user.branch.name,
        timezone: tz,
        timezoneAbbr: formatTimezoneAbbr(tz),
        unitCount,
        branchCount,
      };
    }
  } else {
    for (const unit of units) {
      const found = unit.branches.find((b) => b.id === selectedScope);
      if (found) {
        return {
          scopeLabel: `${unit.name} › ${found.name} (${found.code})`,
          scopeShortLabel: found.name,
          unitName: unit.name,
          branchName: found.name,
          timezone: found.timezone,
          timezoneAbbr: formatTimezoneAbbr(found.timezone),
          unitCount,
          branchCount,
        };
      }
    }
  }

  return {
    scopeLabel: `All business units (${unitCount})`,
    scopeShortLabel: "All Units",
    unitName: null,
    branchName: null,
    timezone: defaultTz,
    timezoneAbbr: formatTimezoneAbbr(defaultTz),
    unitCount,
    branchCount,
  };
}

function splitHref(href: string): { path: string; search: string } {
  const qIndex = href.indexOf("?");
  if (qIndex === -1) return { path: href, search: "" };
  return { path: href.slice(0, qIndex), search: href.slice(qIndex + 1) };
}

function matchesQueryParams(expectedSearch: string, currentParams: URLSearchParams): boolean {
  for (const [key, value] of new URLSearchParams(expectedSearch).entries()) {
    if (currentParams.get(key) !== value) return false;
  }
  return true;
}

/**
 * Determines whether a sidebar sub-item is active, ensuring query-less base items
 * (like `/pos`) stay inactive when a sibling query-tab item (like `/pos?tab=sync`) matches.
 */
export function isNavSubItemActive(
  sub: DdnsNavSubItem,
  siblings: readonly DdnsNavSubItem[],
  pathname: string,
  currentSearch = "",
): boolean {
  const { path: subPath, search: subSearch } = splitHref(sub.href);
  const currentParams = new URLSearchParams(
    currentSearch.startsWith("?") ? currentSearch.slice(1) : currentSearch,
  );

  if (subSearch) {
    return pathname === subPath && matchesQueryParams(subSearch, currentParams);
  }

  if (pathname !== subPath && !pathname.startsWith(`${subPath}/`)) return false;

  const hasActiveQuerySibling =
    pathname === subPath &&
    siblings.some((other) => {
      if (other.key === sub.key) return false;
      const parsed = splitHref(other.href);
      return parsed.path === subPath && parsed.search !== "" && matchesQueryParams(parsed.search, currentParams);
    });

  return !hasActiveQuerySibling;
}

const APPROVALS_TAB_BREADCRUMBS: Record<string, string> = {
  needs_my_decision: "Needs my decision",
  pending: "Pending",
  escalated: "Escalated",
  payroll_final: "Payroll final",
  my_submissions: "My Submissions",
  history: "History",
};

const FINANCE_LEAF_BREADCRUMBS: Record<
  string,
  { parentLabel: string; parentHref: string; leafLabel: string }
> = {
  "/finance/coa/accounts/create": {
    parentLabel: "COA & Opening Balance",
    parentHref: "/finance/coa",
    leafLabel: "Create COA Account",
  },
  "/finance/coa/opening-balances/create": {
    parentLabel: "COA & Opening Balance",
    parentHref: "/finance/coa",
    leafLabel: "Submit Opening Balance",
  },
  "/finance/journals/create": {
    parentLabel: "Journals & GL",
    parentHref: "/finance/journals",
    leafLabel: "Submit Manual Journal",
  },
  "/finance/cash-bank/accounts/create": {
    parentLabel: "Cash, Bank & Recs",
    parentHref: "/finance/cash-bank",
    leafLabel: "Create Cash / Bank Account",
  },
  "/finance/cash-bank/reconciliations/create": {
    parentLabel: "Cash, Bank & Recs",
    parentHref: "/finance/cash-bank",
    leafLabel: "Start Bank Reconciliation",
  },
  "/finance/periods/tax-amendments/create": {
    parentLabel: "Periods & Tax Amendments",
    parentHref: "/finance/periods?tab=SPT",
    leafLabel: "Create Tax Amendment",
  },
};

/** Derives the topbar breadcrumb trail from DDNS groups, pathname, and query string. */
export function resolveErpBreadcrumb(
  groups: DdnsNavGroup[],
  pathname: string,
  search = "",
): ErpBreadcrumb {
  const financeLeaf = FINANCE_LEAF_BREADCRUMBS[pathname];
  if (financeLeaf) {
    return {
      parentLabel: "Finance",
      parentHref: financeLeaf.parentHref,
      currentLabel: financeLeaf.parentLabel,
      leafLabel: financeLeaf.leafLabel,
    };
  }
  if (pathname === "/profile/security" || pathname.startsWith("/profile/")) {
    return { parentLabel: "Account", currentLabel: "Settings & Security" };
  }
  if (pathname === "/hr/payroll/settings") {
    return {
      parentLabel: "Payroll Runs",
      parentHref: "/hr/payroll",
      currentLabel: "BPJS & Tax Settings",
    };
  }
  if (pathname === "/hr/payroll" || pathname.startsWith("/hr/payroll/")) {
    return { parentLabel: "HR & Payroll", currentLabel: "Payroll Runs" };
  }
  if (pathname === "/approvals" || pathname.startsWith("/approvals/")) {
    const query = search.startsWith("?") ? search.slice(1) : search;
    const tab = new URLSearchParams(query).get("tab");
    const approvalsNav = groups
      .flatMap((g) => g.items)
      .find((item) => item.key === "approvals");
    const rootLabel = approvalsNav?.label ?? "Approvals";
    const isNonApprover = rootLabel === "My Submissions";
    const tabLabel = isNonApprover
      ? tab === "history"
        ? APPROVALS_TAB_BREADCRUMBS.history
        : tab
          ? "Active"
          : undefined
      : tab
        ? APPROVALS_TAB_BREADCRUMBS[tab]
        : undefined;
    return tabLabel
      ? { parentLabel: rootLabel, currentLabel: tabLabel }
      : { parentLabel: "Operations", currentLabel: rootLabel };
  }

  for (const group of groups) {
    for (const item of group.items) {
      if (item.children) {
        const activeSub = item.children.find((sub) =>
          isNavSubItemActive(sub, item.children ?? [], pathname, search),
        );
        if (activeSub) {
          return { parentLabel: item.label, currentLabel: activeSub.label };
        }
      }

      const itemBaseHref = item.href.split("?")[0];
      if (
        pathname === itemBaseHref ||
        (itemBaseHref !== "/dashboard" && pathname.startsWith(`${itemBaseHref}/`))
      ) {
        return { parentLabel: group.label, currentLabel: item.label };
      }
    }
  }

  if (pathname === "/pos" || pathname.startsWith("/pos/")) {
    return { parentLabel: "Add-on Modules", currentLabel: "Point of Sale" };
  }

  if (
    pathname === "/sales-channels" ||
    pathname.startsWith("/sales-channels/") ||
    pathname === "/sales/channels" ||
    pathname.startsWith("/sales/channels/")
  ) {
    return { parentLabel: "Add-on Modules", currentLabel: "Sales Channels" };
  }

  return { parentLabel: "Workspace", currentLabel: "Overview" };
}
