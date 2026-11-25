import type { WorkspaceContextDto } from "@japra/api-contract";

export interface DdnsNavItem {
  key: string;
  label: string;
  href: string;
  icon:
    | "approvals"
    | "dashboard"
    | "sales"
    | "purchasing"
    | "inventory"
    | "finance"
    | "hr"
    | "pos"
    | "manufacturing"
    | "projects"
    | "crm"
    | "assets"
    | "channels"
    | "units"
    | "members"
    | "roles"
    | "controls"
    | "billing"
    | "audit"
    | "settings";
  badge?: "Upgrade" | "Sprint 2B" | "Sprint 3+";
  locked?: boolean;
  lockedReason?: string;
  implemented?: boolean;
}

export interface DdnsNavGroup {
  key: "OPERATIONS" | "ADD_ON_MODULES" | "WORKSPACE" | "SYSTEM";
  label: string;
  showViewOnlyBadge: boolean;
  items: DdnsNavItem[];
}

export interface SidebarStatusCard {
  tone: "hard_suspended" | "suspended" | "grace" | "trial" | "deputy";
  title: string;
  subtitle: string;
  ctaLabel?: string;
  ctaHref?: string;
}

export interface TopSystemBanner {
  priority: number;
  tone: "danger" | "warning" | "neutral";
  message: string;
  ctaLabel?: string;
  ctaHref?: string;
}

/**
 * Resolves the canonical role accent color variable defined in tokens.css (PRD 08 & Gate 3).
 */
export function resolveRoleAccentVar(roles: string[]): { label: string; colorVar: string } {
  const set = new Set(roles.map((r) => r.toUpperCase()));
  if (set.has("TENANT_ADMIN") || set.has("CO_ADMIN")) {
    return { label: set.has("CO_ADMIN") ? "Co-Admin" : "Tenant Admin", colorVar: "var(--role-tenant-admin)" };
  }
  if (set.has("BRANCH_MANAGER")) return { label: "Branch Manager", colorVar: "var(--role-branch-manager)" };
  if (set.has("ACCOUNTANT")) return { label: "Branch Accountant", colorVar: "var(--role-accountant)" };
  if (set.has("WAREHOUSE_STAFF")) return { label: "Warehouse Staff", colorVar: "var(--role-warehouse)" };
  if (set.has("PURCHASING")) return { label: "Purchasing Staff", colorVar: "var(--role-purchasing)" };
  if (set.has("SALES_STAFF")) return { label: "Sales Staff", colorVar: "var(--role-sales)" };
  if (set.has("HR_PAYROLL")) return { label: "HR & Payroll", colorVar: "var(--role-hr)" };
  if (set.has("PROJECT_STAFF")) return { label: "Project Staff", colorVar: "var(--role-project)" };
  if (set.has("CASHIER")) return { label: "POS Cashier", colorVar: "var(--role-pos-cashier)" };
  return { label: "Workspace Member", colorVar: "var(--accent)" };
}

/**
 * Pure DDNS (Dynamic Domain Navigation System) builder implementing PRD 02 §5.2–5.4.
 */
export function buildDdnsNavigation(
  ctx: WorkspaceContextDto,
  selectedBranchId: string | "ALL",
): DdnsNavGroup[] {
  const { user, tenant, deputy, organization } = ctx;
  const isTa = user.is_tenant_admin;
  const perms = new Set(user.permissions);
  const tier = (tenant?.subscription_tier ?? "TRIAL").toUpperCase();
  const status = (tenant?.status ?? "ACTIVE").toUpperCase();
  const isBasic = tier === "BASIC";
  const isActingAsBm = isTa && user.acting_as_bm_branch_id !== null && selectedBranchId === user.acting_as_bm_branch_id;

  // Hard Suspended Tenant Admin is strictly locked to the 4 recovery routes (PRD 16 §1.2)
  if (status === "HARD_SUSPENDED" && isTa) {
    return [
      {
        key: "WORKSPACE",
        label: "RECOVERY ROUTES",
        showViewOnlyBadge: false,
        items: [
          { key: "billing", label: "Billing & Restore", href: "/workspace/billing", icon: "billing", implemented: true },
          { key: "units", label: "Units & Branches", href: "/workspace/units", icon: "units", implemented: true },
          { key: "security", label: "Account Security", href: "/profile/security", icon: "settings", implemented: true },
        ],
      },
    ];
  }

  // Resolve active modules for the selected scope
  const activeModules = new Set<string>();
  if (selectedBranchId === "ALL") {
    for (const m of organization.ddns.union_active_modules) {
      activeModules.add(m.toUpperCase());
    }
  } else {
    for (const unit of organization.business_units) {
      for (const branch of unit.branches) {
        if (branch.id === selectedBranchId) {
          for (const m of branch.active_modules) {
            activeModules.add(m.toUpperCase());
          }
        }
      }
    }
  }

  const hasAnyPerm = (...codes: string[]) => codes.some((c) => perms.has(c));

  const operationsItems: DdnsNavItem[] = [];
  if (isTa || deputy !== null || hasAnyPerm("approvals.view", "approvals.approve_level1")) {
    operationsItems.push({
      key: "approvals",
      label: deputy && !deputy.grant_payroll_final ? "Approvals (Payroll Locked)" : "Approvals",
      href: "/dashboard#approvals",
      icon: "approvals",
      badge: "Sprint 2B",
      locked: Boolean(deputy && !deputy.grant_payroll_final),
      lockedReason: deputy && !deputy.grant_payroll_final
        ? "Submenu Payroll final terkunci secara bawaan untuk Deputy Approver (PRD 02 §5.2)."
        : undefined,
    });
  }

  if (isTa || hasAnyPerm("dashboard.view")) {
    operationsItems.push({
      key: "dashboard",
      label: "Dashboard",
      href: "/dashboard",
      icon: "dashboard",
      implemented: true,
    });
  }

  if (isTa || hasAnyPerm("sales.view", "sales.create_order", "sales.create_invoice", "sales.verify_ar")) {
    operationsItems.push({ key: "sales", label: "Sales", href: "/dashboard#sales", icon: "sales", badge: "Sprint 3+" });
  }
  if (isTa || hasAnyPerm("purchasing.view", "purchasing.create_po", "purchasing.receive_grn", "purchasing.verify_3way")) {
    operationsItems.push({ key: "purchasing", label: "Purchasing", href: "/dashboard#purchasing", icon: "purchasing", badge: "Sprint 3+" });
  }
  if (isTa || hasAnyPerm("inventory.view", "inventory.receive_stock", "inventory.stock_opname")) {
    operationsItems.push({
      key: "inventory",
      label: organization.ddns.can_branch_transfer ? "Inventory & Transfers" : "Inventory",
      href: "/dashboard#inventory",
      icon: "inventory",
      badge: "Sprint 3+",
    });
  }
  if (isTa || hasAnyPerm("finance.view", "finance.journal_create", "finance.reconcile_bank")) {
    operationsItems.push({ key: "finance", label: "Finance", href: "/dashboard#finance", icon: "finance", badge: "Sprint 3+" });
  }
  if (isTa || hasAnyPerm("hr.view", "hr.manage_staff", "hr.payroll_draft", "hr.payroll_verify")) {
    operationsItems.push({ key: "hr", label: "HR & Payroll", href: "/dashboard#hr", icon: "hr", badge: "Sprint 3+" });
  }

  // Add-on modules (canonical order per PRD 02 §5.4)
  const addonItems: DdnsNavItem[] = [];
  const addonDefs: Array<{
    moduleKey: string;
    navKey: string;
    label: string;
    icon: DdnsNavItem["icon"];
    permCodes: string[];
    allowedOnBasic: boolean;
  }> = [
    { moduleKey: "POS", navKey: "pos", label: "Point of Sale", icon: "pos", permCodes: ["pos.view_reports", "pos.manage_shifts", "pos.reconcile_quarantine", "pos.operate_register"], allowedOnBasic: true },
    { moduleKey: "MANUFACTURING_BOM_WO", navKey: "manufacturing", label: "Manufacturing", icon: "manufacturing", permCodes: ["manufacturing.view", "manufacturing.create_wo"], allowedOnBasic: false },
    { moduleKey: "PROJECTS", navKey: "projects", label: "Projects & Timesheets", icon: "projects", permCodes: ["projects.view", "projects.manage"], allowedOnBasic: false },
    { moduleKey: "CRM", navKey: "crm", label: "CRM & Loyalty", icon: "crm", permCodes: ["crm.view", "crm.manage"], allowedOnBasic: false },
    { moduleKey: "ASSET_MAINTENANCE", navKey: "assets", label: "Asset & Maintenance", icon: "assets", permCodes: ["assets.view", "assets.manage", "assets.verify_depreciation"], allowedOnBasic: false },
    { moduleKey: "SALES_CHANNELS", navKey: "channels", label: "Sales Channels", icon: "channels", permCodes: ["sales_channels.view", "sales_channels.manage", "sales_channels.reconcile_settlement"], allowedOnBasic: false },
  ];

  for (const addon of addonDefs) {
    const isLockedByPlan = isBasic && !addon.allowedOnBasic;
    const isActiveInScope = activeModules.has(addon.moduleKey);

    if (isTa) {
      if (isLockedByPlan) {
        addonItems.push({
          key: addon.navKey,
          label: addon.label,
          href: "/workspace/billing",
          icon: addon.icon,
          badge: "Upgrade",
          locked: true,
          lockedReason: `Modul ${addon.label} terkunci pada paket Basic. Tingkatkan ke paket Business untuk mengaktifkan.`,
        });
      } else if (isActiveInScope) {
        addonItems.push({
          key: addon.navKey,
          label: addon.label,
          href: `/dashboard#${addon.navKey}`,
          icon: addon.icon,
          badge: "Sprint 3+",
        });
      }
    } else if (!isLockedByPlan && isActiveInScope && hasAnyPerm(...addon.permCodes)) {
      addonItems.push({
        key: addon.navKey,
        label: addon.label,
        href: `/dashboard#${addon.navKey}`,
        icon: addon.icon,
        badge: "Sprint 3+",
      });
    }
  }

  const groups: DdnsNavGroup[] = [];

  if (operationsItems.length > 0) {
    groups.push({
      key: "OPERATIONS",
      label: "OPERATIONS",
      // PRD 02 §5.3: View Only badge is EXCLUSIVE to Tenant Admin (hidden for all 8 branch roles & when Acting as BM)
      showViewOnlyBadge: isTa && !isActingAsBm,
      items: operationsItems,
    });
  }

  if (addonItems.length > 0) {
    groups.push({
      key: "ADD_ON_MODULES",
      label: "ADD-ON MODULES",
      showViewOnlyBadge: isTa && !isActingAsBm,
      items: addonItems,
    });
  }

  // Workspace & System groups are 100% exclusive to Tenant Admin / Co-Admin (never shown to Deputy or branch roles)
  if (isTa) {
    groups.push({
      key: "WORKSPACE",
      label: "WORKSPACE",
      showViewOnlyBadge: false,
      items: [
        { key: "units", label: "Units & Branches", href: "/workspace/units", icon: "units", implemented: true },
        { key: "members", label: "Members", href: "/workspace/members", icon: "members", implemented: true },
        { key: "roles", label: "Roles & Permissions", href: "/workspace/roles", icon: "roles", implemented: true },
        { key: "controls", label: "Controls & SoD", href: "/dashboard#controls", icon: "controls", badge: "Sprint 2B" },
        { key: "billing", label: "Billing", href: "/workspace/billing", icon: "billing", implemented: true },
        { key: "audit", label: "Activity Log", href: "/dashboard#audit", icon: "audit", badge: "Sprint 2B" },
      ],
    });
  }

  return groups;
}

/**
 * PRD 02 §5.3 Banner Stacking: returns AT MOST 1 sidebar status card in strict priority order.
 */
export function resolveSidebarStatusCard(ctx: WorkspaceContextDto): SidebarStatusCard | null {
  const status = (ctx.tenant?.status ?? "ACTIVE").toUpperCase();

  if (status === "HARD_SUSPENDED") {
    return {
      tone: "hard_suspended",
      title: "Account hard-suspended",
      subtitle: "Operational access paused. Restore billing to unlock all branches.",
      ctaLabel: "Pay to restore",
      ctaHref: "/workspace/billing",
    };
  }

  if (status === "SUSPENDED_READ_ONLY") {
    return {
      tone: "suspended",
      title: "Subscription suspended",
      subtitle: "View and export only. Approvals and mutations are disabled.",
      ctaLabel: "Choose a plan",
      ctaHref: "/workspace/billing",
    };
  }

  if (status === "GRACE_PERIOD") {
    return {
      tone: "grace",
      title: "Payment overdue / Grace Period",
      subtitle: "Settle your invoice before the workspace shifts to Read-Only.",
      ctaLabel: "Pay now",
      ctaHref: "/workspace/billing",
    };
  }

  if (status === "TRIAL") {
    const days = ctx.tenant?.trial_days_left ?? 14;
    return {
      tone: "trial",
      title: `Trial: ${days} days left`,
      subtitle: "Full add-on sandbox active. Upgrade anytime without data loss.",
      ctaLabel: "Choose a plan",
      ctaHref: "/workspace/billing",
    };
  }

  if (ctx.deputy) {
    const until = ctx.deputy.ends_at
      ? new Date(ctx.deputy.ends_at).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" })
      : "scheduled end";
    return {
      tone: "deputy",
      title: `Acting as Deputy until ${until}`,
      subtitle: ctx.deputy.grant_payroll_final
        ? "Cross-branch approvals & payroll final access granted."
        : "Cross-branch approvals active (Payroll final locked).",
    };
  }

  return null;
}

/**
 * PRD 02 §5.3 Top System Banner Stack: returns primary banner + overflow count for "+N more alerts".
 */
export function resolveTopSystemBanners(ctx: WorkspaceContextDto): TopSystemBanner[] {
  const banners: TopSystemBanner[] = [];

  if (ctx.is_support_session) {
    banners.push({
      priority: 1,
      tone: "danger",
      message: `Support session active by ${ctx.support_staff_name ?? "Japra Support"} — strict READ-ONLY mode enforced at PostgreSQL level.`,
    });
  }

  if (ctx.tenant?.is_pin_cooling_active) {
    const until = ctx.tenant.pin_cooling_ends_at
      ? new Date(ctx.tenant.pin_cooling_ends_at).toLocaleString("id-ID")
      : "24 hours";
    banners.push({
      priority: 2,
      tone: "warning",
      message: `24-Hour High-Risk Cooling Period active until ${until}. High-risk SoD & security changes are temporarily locked.`,
      ctaLabel: "Account Security",
      ctaHref: "/profile/security",
    });
  }

  if (ctx.user.force_change_credentials) {
    banners.push({
      priority: 3,
      tone: "warning",
      message: "Action required: Update your temporary password and/or POS PIN in Profile > Security.",
      ctaLabel: "Update Now",
      ctaHref: "/profile/security",
    });
  }

  if (ctx.user.is_tenant_admin && !ctx.user.is_mfa_enabled && ctx.tenant?.status === "TRIAL") {
    banners.push({
      priority: 4,
      tone: "neutral",
      message: "Enable 2FA/MFA before activating a paid plan or executing high-risk workspace controls.",
      ctaLabel: "Enable 2FA",
      ctaHref: "/profile/security",
    });
  }

  return banners.sort((a, b) => a.priority - b.priority);
}

