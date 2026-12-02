import type { DdnsNavGroup, DdnsNavIcon, DdnsNavItem } from "./types";

export interface QuickSlotRoute {
  key: string;
  label: string;
  href: string;
  icon: DdnsNavIcon;
  isDashboard?: boolean;
}

const PRIORITY_SLOTS: ReadonlyArray<{ key: string; shortLabel: string }> = [
  { key: "approvals", shortLabel: "Approvals" },
  { key: "sales", shortLabel: "Sales" },
  { key: "inventory", shortLabel: "Inventory" },
  { key: "purchasing", shortLabel: "Purchasing" },
  { key: "finance", shortLabel: "Finance" },
  { key: "pos", shortLabel: "POS" },
  { key: "controls", shortLabel: "Controls" },
  { key: "hr", shortLabel: "People" },
];

const SHORT_LABEL_MAP: Readonly<Record<string, string>> = {
  dashboard: "Dashboard",
  approvals: "Approvals",
  sales: "Sales",
  inventory: "Inventory",
  purchasing: "Purchasing",
  finance: "Finance",
  pos: "POS",
  controls: "Controls",
  hr: "People",
  units: "Units",
  members: "Members",
  roles: "Roles",
  billing: "Billing",
  audit: "Activity",
  "inventory-movements": "Movements",
  "inventory-opnames": "Opname",
  "inventory-transfers": "Transfers",
  "purchasing-bills": "Supplier Bills",
  security: "Security",
};

function shortLabelFor(key: string, fallback: string): string {
  return SHORT_LABEL_MAP[key] ?? fallback.split(/\s+/)[0] ?? fallback;
}

export function isQuickSlotActive(href: string, pathname: string): boolean {
  const base = href.split("?")[0];
  if (base === "/dashboard") return pathname === "/dashboard";
  return pathname === base || pathname.startsWith(`${base}/`);
}

/**
 * Resolves up to `limit` role-permitted quick navigation slots strictly from DDNS groups.
 */
export function resolveQuickSlotRoutes(groups: DdnsNavGroup[], limit = 4): QuickSlotRoute[] {
  const flatItems: DdnsNavItem[] = [];
  for (const group of groups) {
    for (const item of group.items) {
      if (item.implemented && !item.locked) {
        flatItems.push(item);
      }
    }
  }

  const byKey = new Map<string, DdnsNavItem>(flatItems.map((item) => [item.key, item]));
  const picked: QuickSlotRoute[] = [];
  const usedBasePaths = new Set<string>();

  const pushRoute = (route: QuickSlotRoute) => {
    const base = route.href.split("?")[0];
    if (usedBasePaths.has(base) || picked.length >= limit) return;
    usedBasePaths.add(base);
    picked.push(route);
  };

  const dashboardItem = byKey.get("dashboard");
  pushRoute({
    key: "dashboard",
    label: "Dashboard",
    href: dashboardItem?.href ?? "/dashboard",
    icon: "dashboard",
    isDashboard: true,
  });

  for (const pref of PRIORITY_SLOTS) {
    const item = byKey.get(pref.key);
    if (item) {
      pushRoute({ key: item.key, label: pref.shortLabel, href: item.href, icon: item.icon });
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

  return picked;
}
