import type { QuickNavSlotPreferenceDto } from "@japra/api-contract";
import type { DdnsNavGroup, DdnsNavIcon, DdnsNavItem } from "./types";

export type QuickNavIconKey =
  | DdnsNavIcon
  | "home"
  | "trend"
  | "clock"
  | "check"
  | "sparkles"
  | "bell"
  | "sync"
  | "terminal";

export interface QuickNavIconOption {
  key: QuickNavIconKey;
  label: string;
}

export const QUICK_NAV_ICON_OPTIONS: ReadonlyArray<QuickNavIconOption> = [
  { key: "dashboard", label: "Grid" },
  { key: "home", label: "Home" },
  { key: "approvals", label: "Approval" },
  { key: "sales", label: "Sales" },
  { key: "purchasing", label: "Cart" },
  { key: "inventory", label: "Package" },
  { key: "finance", label: "Wallet" },
  { key: "hr", label: "People" },
  { key: "pos", label: "POS" },
  { key: "manufacturing", label: "Factory" },
  { key: "projects", label: "Briefcase" },
  { key: "crm", label: "CRM" },
  { key: "assets", label: "Wrench" },
  { key: "channels", label: "Store" },
  { key: "units", label: "Buildings" },
  { key: "members", label: "Directory" },
  { key: "roles", label: "Key" },
  { key: "controls", label: "Shield" },
  { key: "billing", label: "Billing" },
  { key: "audit", label: "Activity" },
  { key: "settings", label: "Settings" },
  { key: "trend", label: "Trend" },
  { key: "clock", label: "Clock" },
  { key: "check", label: "Check" },
  { key: "sparkles", label: "Sparkles" },
  { key: "bell", label: "Bell" },
  { key: "sync", label: "Sync" },
  { key: "terminal", label: "Terminal" },
];

export const QUICK_NAV_ICON_KEYS: ReadonlyArray<QuickNavIconKey> = QUICK_NAV_ICON_OPTIONS.map(
  (opt) => opt.key,
);

const QUICK_NAV_ICON_SET = new Set<string>(QUICK_NAV_ICON_KEYS);

export function isQuickNavIconKey(value: string): value is QuickNavIconKey {
  return QUICK_NAV_ICON_SET.has(value);
}

export interface QuickSlotRoute {
  key: string;
  label: string;
  href: string;
  icon: QuickNavIconKey;
  isDashboard?: boolean;
}

export interface SelectableQuickSlotOption {
  key: string;
  label: string;
  shortLabel: string;
  href: string;
  defaultIcon: QuickNavIconKey;
  groupLabel: string;
  isSubPage: boolean;
  parentLabel?: string;
}

const PRIORITY_SLOTS: ReadonlyArray<{ key: string; shortLabel: string }> = [
  { key: "approvals", shortLabel: "Approvals" },
  { key: "sales", shortLabel: "Sales" },
  { key: "inventory", shortLabel: "Inventory" },
  { key: "purchasing", shortLabel: "Purchasing" },
  { key: "finance", shortLabel: "Finance" },
  { key: "pos", shortLabel: "POS" },
  { key: "projects", shortLabel: "Projects" },
  { key: "controls", shortLabel: "Controls" },
  { key: "hr", shortLabel: "People" },
];

const SHORT_LABEL_MAP: Readonly<Record<string, string>> = {
  dashboard: "Dashboard",
  approvals: "Approvals",
  sales: "Sales",
  "sales-quotations": "Quotations",
  "sales-orders": "Orders",
  "sales-invoices": "Invoices",
  "sales-receipts": "Receipts",
  "sales-credit-notes": "Credit Notes",
  "sales-customers": "Customers",
  "sales-price-lists": "Price Lists",
  channels: "Channels",
  inventory: "Inventory",
  "inventory-stock": "Stock",
  "inventory-items": "Items",
  "inventory-movements": "Movements",
  "inventory-opnames": "Opname",
  "inventory-adjustments": "Adjustments",
  "inventory-replenishment": "Reorder",
  "inventory-reports": "Valuation",
  "inventory-transfers": "Transfers",
  "inventory-requisitions": "Requisitions",
  purchasing: "Purchasing",
  "purchasing-orders": "PO",
  "purchasing-grn": "GRN",
  "purchasing-bills": "Bills",
  "purchasing-suppliers": "Suppliers",
  finance: "Finance",
  "finance-accounts": "COA",
  "finance-journals": "Journals",
  "finance-reports": "Reports",
  "finance-cash": "Cash",
  "finance-periods": "Periods",
  pos: "POS",
  projects: "Projects",
  "projects-list": "Projects",
  "projects-timesheets": "Timesheets",
  controls: "Controls",
  hr: "People",
  "hr-employees": "Employees",
  "hr-payroll": "Payroll",
  units: "Units",
  members: "Members",
  roles: "Roles",
  billing: "Billing",
  audit: "Activity",
  security: "Security",
};

function shortLabelFor(key: string, fallback: string): string {
  if (key === "approvals" && fallback === "My Submissions") {
    return "Submissions";
  }
  return SHORT_LABEL_MAP[key] ?? fallback.split(/\s+/)[0] ?? fallback;
}

function normalizeHref(href: string): string {
  return href.trim();
}

export function isQuickSlotActive(
  href: string,
  pathname: string,
  currentSearch = "",
): boolean {
  const [base, query] = href.split("?");
  if (query) {
    if (pathname !== base) return false;
    const expected = new URLSearchParams(query);
    const actual = new URLSearchParams(currentSearch.replace(/^\?/, ""));
    for (const [k, v] of expected.entries()) {
      if (actual.get(k) !== v) return false;
    }
    return true;
  }
  if (base === "/dashboard") return pathname === "/dashboard";
  return pathname === base || pathname.startsWith(`${base}/`);
}

const MODULE_PREFIX_SLOT_KEYS = new Set([
  "sales",
  "purchasing",
  "inventory",
  "finance",
  "hr",
  "projects",
]);

/**
 * Picks the single most specific active quick-slot key for the current route.
 * Useful when both a parent route (e.g. `/pos`) and a query-filtered sub-route
 * (e.g. `/pos?tab=quarantine`) are pinned simultaneously, or when a module-level
 * slot (e.g. `sales` -> `/sales/orders`) is active on a sibling route like `/sales/customers`.
 */
export function findActiveQuickSlotKey(
  slots: ReadonlyArray<QuickSlotRoute>,
  pathname: string,
  currentSearch = "",
): string | null {
  let best: { key: string; score: number } | null = null;
  for (const slot of slots) {
    if (isQuickSlotActive(slot.href, pathname, currentSearch)) {
      const [base, query] = slot.href.split("?");
      const score = (query ? 1000 : 0) + base.length;
      if (!best || score > best.score) {
        best = { key: slot.key, score };
      }
      continue;
    }

    if (
      MODULE_PREFIX_SLOT_KEYS.has(slot.key) &&
      (pathname === `/${slot.key}` || pathname.startsWith(`/${slot.key}/`))
    ) {
      const score = 1;
      if (!best || score > best.score) {
        best = { key: slot.key, score };
      }
    }
  }
  return best?.key ?? null;
}

interface CatalogEntry {
  key: string;
  label: string;
  shortLabel: string;
  href: string;
  defaultIcon: QuickNavIconKey;
  groupLabel: string;
  isSubPage: boolean;
  parentLabel?: string;
}

function buildPermittedCatalog(groups: DdnsNavGroup[]): {
  flatItems: DdnsNavItem[];
  byKey: Map<string, CatalogEntry>;
  selectable: SelectableQuickSlotOption[];
} {
  const flatItems: DdnsNavItem[] = [];
  const byKey = new Map<string, CatalogEntry>();
  const selectable: SelectableQuickSlotOption[] = [];
  const seenSelectableHrefs = new Set<string>();

  for (const group of groups) {
    for (const item of group.items) {
      if (!item.implemented || item.locked) continue;
      flatItems.push(item);

      const entry: CatalogEntry = {
        key: item.key,
        label: item.label,
        shortLabel: shortLabelFor(item.key, item.label),
        href: normalizeHref(item.href),
        defaultIcon: item.icon,
        groupLabel: group.label,
        isSubPage: false,
      };
      byKey.set(item.key, entry);

      if (!seenSelectableHrefs.has(entry.href)) {
        seenSelectableHrefs.add(entry.href);
        selectable.push(entry);
      }

      for (const sub of item.children ?? []) {
        if (sub.locked) continue;
        const subHref = normalizeHref(sub.href);
        const subEntry: CatalogEntry = {
          key: sub.key,
          label: `${item.label} › ${sub.label}`,
          shortLabel: shortLabelFor(sub.key, sub.label),
          href: subHref,
          defaultIcon: item.icon,
          groupLabel: group.label,
          isSubPage: true,
          parentLabel: item.label,
        };
        if (!byKey.has(sub.key)) {
          byKey.set(sub.key, subEntry);
        }
        if (!seenSelectableHrefs.has(subHref)) {
          seenSelectableHrefs.add(subHref);
          selectable.push(subEntry);
        }
      }
    }
  }

  if (!byKey.has("dashboard")) {
    const dashboardEntry: CatalogEntry = {
      key: "dashboard",
      label: "Dashboard",
      shortLabel: "Dashboard",
      href: "/dashboard",
      defaultIcon: "dashboard",
      groupLabel: "Overview",
      isSubPage: false,
    };
    byKey.set("dashboard", dashboardEntry);
    if (!seenSelectableHrefs.has(dashboardEntry.href)) {
      seenSelectableHrefs.add(dashboardEntry.href);
      selectable.unshift(dashboardEntry);
    }
  }

  if (!byKey.has("security")) {
    const securityEntry: CatalogEntry = {
      key: "security",
      label: "Profile & Security",
      shortLabel: "Security",
      href: "/profile/security",
      defaultIcon: "settings",
      groupLabel: "Account",
      isSubPage: false,
    };
    byKey.set("security", securityEntry);
    if (!seenSelectableHrefs.has(securityEntry.href)) {
      seenSelectableHrefs.add(securityEntry.href);
      selectable.push(securityEntry);
    }
  }

  return { flatItems, byKey, selectable };
}

/**
 * Lists all top-level modules and sub-pages permitted by the current DDNS navigation
 * that a user can choose in Quick Navigation settings.
 */
export function listSelectableQuickSlotOptions(
  groups: DdnsNavGroup[],
): SelectableQuickSlotOption[] {
  return buildPermittedCatalog(groups).selectable;
}

/**
 * Resolves up to `limit` role-permitted quick navigation slots strictly from DDNS groups,
 * honoring saved user preferences when present and falling back to default priority routes
 * for any missing or no-longer-permitted slots.
 */
export function resolveQuickSlotRoutes(
  groups: DdnsNavGroup[],
  limit = 4,
  preferences?: ReadonlyArray<QuickNavSlotPreferenceDto> | null,
): QuickSlotRoute[] {
  const { flatItems, byKey } = buildPermittedCatalog(groups);
  const itemByKey = new Map<string, DdnsNavItem>(flatItems.map((item) => [item.key, item]));
  const picked: QuickSlotRoute[] = [];
  const usedHrefs = new Set<string>();

  const pushRoute = (route: QuickSlotRoute) => {
    const normalized = normalizeHref(route.href);
    if (usedHrefs.has(normalized) || picked.length >= limit) return;
    usedHrefs.add(normalized);
    picked.push({ ...route, href: normalized });
  };

  // 1. Honor user's saved preferences first (only for currently permitted routes)
  if (Array.isArray(preferences) && preferences.length > 0) {
    for (const pref of preferences) {
      const entry = byKey.get(pref.key);
      if (!entry) continue;
      const icon: QuickNavIconKey = isQuickNavIconKey(pref.icon) ? pref.icon : entry.defaultIcon;
      pushRoute({
        key: entry.key,
        label: entry.shortLabel,
        href: entry.href,
        icon,
        isDashboard: entry.key === "dashboard",
      });
    }
  }

  // 2. Fill remaining slots (or all slots when no custom preferences are saved) with defaults
  if (picked.length < limit) {
    const dashboardItem = itemByKey.get("dashboard");
    pushRoute({
      key: "dashboard",
      label: "Dashboard",
      href: dashboardItem?.href ?? "/dashboard",
      icon: "dashboard",
      isDashboard: true,
    });

    for (const pref of PRIORITY_SLOTS) {
      const item = itemByKey.get(pref.key);
      if (item) {
        const label =
          item.key === "approvals" && item.label === "My Submissions"
            ? "Submissions"
            : pref.shortLabel;
        pushRoute({ key: item.key, label, href: item.href, icon: item.icon });
      }
    }

    for (const item of flatItems) {
      pushRoute({
        key: item.key,
        label: shortLabelFor(item.key, item.label),
        href: item.href,
        icon: item.icon,
      });
    }

    for (const item of flatItems) {
      for (const sub of item.children ?? []) {
        if (!sub.locked) {
          pushRoute({
            key: sub.key,
            label: shortLabelFor(sub.key, sub.label),
            href: sub.href,
            icon: item.icon,
          });
        }
      }
    }

    pushRoute({
      key: "security",
      label: "Security",
      href: "/profile/security",
      icon: "settings",
    });
  }

  return picked;
}
