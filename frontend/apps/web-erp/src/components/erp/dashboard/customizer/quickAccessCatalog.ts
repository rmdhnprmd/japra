import type {
  DashboardQuickAccessPreferenceDto,
  WorkspaceContextDto,
} from "@japra/api-contract";
import type { ErpIconKey } from "@/components/erp/shared/ui/ErpSolidIcon";
import { hasWorkspacePermission } from "@/components/erp/shared/utils/erpPermissions";
import {
  buildDdnsNavigation,
  hasAddonAccess,
  isPosSupervisoryDeviceManager,
} from "@/lib/workspace/ddnsNav";

export type QuickAccessCategory = "Operations" | "Workspace" | "Account";

export interface QuickAccessCatalogItem {
  /** Stable key used for persistence (matches href) */
  href: string;
  title: string;
  description: string;
  icon: ErpIconKey;
  toneClass: string;
  category: QuickAccessCategory;
  /** Included in the default selection when quick_access.items === null */
  defaultSelected: boolean;
}

const MODULE_META: Readonly<
  Record<string, { description: string; toneClass: string; defaultSelected?: boolean }>
> = {
  inventory: {
    description: "Track stock levels, warehouses, transfers, and stock opname.",
    toneClass: "bg-tint-sky text-[var(--tint-ink-sky)]",
    defaultSelected: true,
  },
  purchasing: {
    description: "Manage purchase orders, suppliers, goods receipts, and bills.",
    toneClass: "bg-tint-peach text-[var(--tint-ink-peach)]",
    defaultSelected: true,
  },
  sales: {
    description: "Create quotations, sales orders, deliveries, and invoices.",
    toneClass: "bg-tint-mint text-[var(--tint-ink-mint)]",
    defaultSelected: true,
  },
  finance: {
    description: "Monitor cash & bank, journals, AR/AP, and financial reports.",
    toneClass: "bg-tint-sky text-[var(--tint-ink-sky)]",
    defaultSelected: true,
  },
  hr: {
    description: "Manage employees, daily attendance, leave requests, and payroll.",
    toneClass: "bg-tint-lavender text-[var(--tint-ink-lavender)]",
    defaultSelected: true,
  },
  approvals: {
    description: "Review pending requests, bulk approve, and track SLAs.",
    toneClass: "bg-tint-lavender text-[var(--tint-ink-lavender)]",
    defaultSelected: true,
  },
  pos: {
    description: "Pair POS terminals, rotate device keys, and resolve offline syncs.",
    toneClass: "bg-tint-sky text-[var(--tint-ink-sky)]",
    defaultSelected: true,
  },
  manufacturing: {
    description: "Manage BOMs, work orders, and production batches.",
    toneClass: "bg-tint-peach text-[var(--tint-ink-peach)]",
  },
  projects: {
    description: "Manage client projects, milestone deliverables, and billable timesheets.",
    toneClass: "bg-tint-lavender text-[var(--tint-ink-lavender)]",
    defaultSelected: true,
  },
  crm: {
    description: "Manage customer loyalty, tiers, and retention programs.",
    toneClass: "bg-tint-mint text-[var(--tint-ink-mint)]",
  },
  "sales-channels": {
    description: "Sync marketplace orders, storefronts, and omni-channel stock.",
    toneClass: "bg-tint-sky text-[var(--tint-ink-sky)]",
  },
  "warehouse-advanced": {
    description: "Manage bin locations, putaway rules, and wave picking.",
    toneClass: "bg-tint-peach text-[var(--tint-ink-peach)]",
  },
};

/**
 * Builds the RBAC-permitted Quick Access catalog from top-level DDNS modules
 * plus Workspace & Account shortcuts (no nested sub-pages).
 */
export function buildQuickAccessCatalog(
  context: WorkspaceContextDto,
  selectedBranchId: string | "ALL",
): QuickAccessCatalogItem[] {
  const isTenantAdmin = context.user.is_tenant_admin;
  const canAccessPos = hasAddonAccess(context, selectedBranchId, "POS");
  const canManagePosDevices = isPosSupervisoryDeviceManager(context, selectedBranchId);
  const canAccessApprovals =
    isTenantAdmin ||
    context.deputy !== null ||
    hasWorkspacePermission(context, "approvals.view", "approvals.approve_level1");

  const items: QuickAccessCatalogItem[] = [];
  const seenHrefs = new Set<string>();

  const pushUnique = (item: QuickAccessCatalogItem) => {
    if (seenHrefs.has(item.href)) return;
    seenHrefs.add(item.href);
    items.push(item);
  };

  // 1. Top-level RBAC-permitted operational & addon modules from DDNS navigation
  const navGroups = buildDdnsNavigation(context, selectedBranchId);
  for (const group of navGroups) {
    if (group.key === "WORKSPACE" || group.key === "SYSTEM") continue;
    for (const navItem of group.items) {
      if (navItem.key === "dashboard" || !navItem.implemented) continue;

      if (navItem.key === "pos") {
        if (!canAccessPos) continue;
        const posHref = canManagePosDevices ? "/pos" : "/pos?tab=orders";
        pushUnique({
          href: posHref,
          title: "Point of Sale",
          description: canManagePosDevices
            ? MODULE_META.pos.description
            : "Review Z-reports, resolve sync errors, and reconcile quarantined batches.",
          icon: "pos",
          toneClass: MODULE_META.pos.toneClass,
          category: "Operations",
          defaultSelected: true,
        });
        continue;
      }

      if (navItem.key === "approvals") {
        if (!canAccessApprovals) continue;
        pushUnique({
          href: "/approvals",
          title: "Approval Inbox",
          description: MODULE_META.approvals.description,
          icon: "approvals",
          toneClass: MODULE_META.approvals.toneClass,
          category: "Operations",
          defaultSelected: true,
        });
        continue;
      }

      const meta = MODULE_META[navItem.key];
      pushUnique({
        href: navItem.href,
        title: navItem.label,
        description: meta?.description ?? `Open ${navItem.label} workspace.`,
        icon: navItem.icon,
        toneClass: meta?.toneClass ?? "bg-tint-sky text-[var(--tint-ink-sky)]",
        category: "Operations",
        // For Tenant Admin, preserve historical compact default (POS + Approvals + Workspace + Security)
        // For non-admin staff/BM, include their permitted operational modules by default
        defaultSelected: !isTenantAdmin && Boolean(meta?.defaultSelected),
      });
    }
  }

  // 2. Workspace governance shortcuts (Tenant Admin)
  if (isTenantAdmin) {
    const workspaceItems: QuickAccessCatalogItem[] = [
      {
        href: "/workspace/controls",
        title: "Controls & SoD",
        description: "Set manager limits, configure SoD profiles, and manage auditor emails.",
        icon: "controls",
        toneClass: "bg-tint-peach text-[var(--tint-ink-peach)]",
        category: "Workspace",
        defaultSelected: true,
      },
      {
        href: "/workspace/activity-log",
        title: "Activity Log",
        description: "Browse immutable audit events and export CSV trails.",
        icon: "audit",
        toneClass: "bg-tint-lavender text-[var(--tint-ink-lavender)]",
        category: "Workspace",
        defaultSelected: true,
      },
      {
        href: "/workspace/members",
        title: "Members & Deputies",
        description: "Onboard staff, transfer branches, and assign deputy approvers.",
        icon: "members",
        toneClass: "bg-tint-sky text-[var(--tint-ink-sky)]",
        category: "Workspace",
        defaultSelected: true,
      },
      {
        href: "/workspace/units",
        title: "Units & Branches",
        description: "Manage business units, branch time zones, and plan quotas.",
        icon: "units",
        toneClass: "bg-tint-mint text-[var(--tint-ink-mint)]",
        category: "Workspace",
        defaultSelected: true,
      },
      {
        href: "/workspace/roles",
        title: "Roles & Permissions",
        description: "Manage built-in roles, SoD task markers, and custom templates.",
        icon: "roles",
        toneClass: "bg-tint-peach text-[var(--tint-ink-peach)]",
        category: "Workspace",
        defaultSelected: true,
      },
    ];
    for (const ws of workspaceItems) {
      pushUnique(ws);
    }
  }

  // 3. Account shortcut (always available)
  pushUnique({
    href: "/profile/security",
    title: "Account Security",
    description: "Update your password, rotate POS/Online PINs, and manage 2FA.",
    icon: "settings",
    toneClass: "bg-tint-mint text-[var(--tint-ink-mint)]",
    category: "Account",
    defaultSelected: true,
  });

  return items;
}

export function getDefaultQuickAccessHrefs(catalog: QuickAccessCatalogItem[]): string[] {
  return catalog.filter((item) => item.defaultSelected).map((item) => item.href);
}

/**
 * Resolves the final Quick Access items to render, strictly intersecting saved hrefs
 * with the live RBAC-filtered catalog so revoked permissions never appear.
 */
export function resolveQuickAccessItems(
  catalog: QuickAccessCatalogItem[],
  preference: DashboardQuickAccessPreferenceDto | null | undefined,
): QuickAccessCatalogItem[] {
  if (preference && !preference.enabled) {
    return [];
  }

  if (!preference || preference.items === null) {
    return catalog.filter((item) => item.defaultSelected);
  }

  const catalogByHref = new Map<string, QuickAccessCatalogItem>();
  for (const item of catalog) {
    catalogByHref.set(item.href, item);
  }

  const resolved: QuickAccessCatalogItem[] = [];
  for (const href of preference.items) {
    const match = catalogByHref.get(href);
    if (match) resolved.push(match);
  }
  return resolved;
}
