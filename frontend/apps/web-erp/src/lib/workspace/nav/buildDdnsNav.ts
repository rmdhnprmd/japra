import type { WorkspaceContextDto } from "@japra/api-contract";
import { resolveApprovalAccess } from "./approvalsAccess";
import {
  ADDON_NAV_DEFS,
  DEFAULT_ROLE_ACCENT,
  OPERATION_NAV_DEFS,
  POS_SUB_NAV_DEFS,
  RECOVERY_NAV_ITEMS,
  ROLE_ACCENT_RULES,
  WORKSPACE_NAV_ITEMS,
  type AddonNavDef,
  type NavPermissionContext,
  type OperationNavDef,
} from "./config";
import type { DdnsNavGroup, DdnsNavItem, DdnsNavSubItem } from "./types";

type PermissionChecker = (...codes: readonly string[]) => boolean;

const NON_INVENTORY_MODULE_MARKERS = [
  "SALES_SERVICES",
  "SALES_MILESTONE",
  "PURCHASING_NON_STOCK",
  "PURCHASING_SERVICES",
] as const;

/**
 * Resolves the canonical role accent color variable defined in tokens.css (PRD 08 & Gate 3).
 */
export function resolveRoleAccentVar(roles: string[]): {
  label: string;
  colorVar: string;
} {
  const roleSet = new Set(roles.map((r) => r.toUpperCase()));
  const matched = ROLE_ACCENT_RULES.find((rule) => roleSet.has(rule.role));
  return matched
    ? { label: matched.label, colorVar: matched.colorVar }
    : { ...DEFAULT_ROLE_ACCENT };
}

function resolveActiveModules(
  organization: WorkspaceContextDto["organization"],
  selectedBranchId: string | "ALL",
): Set<string> {
  if (selectedBranchId === "ALL") {
    return new Set(
      organization.ddns.union_active_modules.map((m) => m.toUpperCase()),
    );
  }

  const branch = organization.business_units
    .flatMap((unit) => unit.branches)
    .find((b) => b.id === selectedBranchId);

  return new Set((branch?.active_modules ?? []).map((m) => m.toUpperCase()));
}

function resolveHasInventoryModule(
  organization: WorkspaceContextDto["organization"],
  selectedBranchId: string | "ALL",
  activeModules: Set<string>,
): boolean {
  if (activeModules.has("INVENTORY")) {
    return true;
  }

  if (selectedBranchId === "ALL") {
    return organization.business_units.some(
      (unit) =>
        (unit.unit_type === "RETAIL" || unit.unit_type === "MANUFACTURING") &&
        unit.branches.length > 0,
    );
  }

  const parentUnit = organization.business_units.find((unit) =>
    unit.branches.some((branch) => branch.id === selectedBranchId),
  );
  if (parentUnit) {
    return (
      parentUnit.unit_type === "RETAIL" ||
      parentUnit.unit_type === "MANUFACTURING"
    );
  }

  return !NON_INVENTORY_MODULE_MARKERS.some((marker) =>
    activeModules.has(marker),
  );
}

function buildApprovalsNavItem(
  ctx: WorkspaceContextDto,
  isActingAsBm: boolean,
  hasAnyPerm: PermissionChecker,
): DdnsNavItem {
  const access = resolveApprovalAccess(ctx);
  const { deputy } = ctx;

  if (!access.isApprover) {
    return {
      key: "approvals",
      label: access.navLabel,
      href: access.defaultHref,
      icon: "approvals",
      implemented: true,
      children: [
        {
          key: "approvals-my-submissions",
          label: "Active",
          href: "/approvals?tab=my_submissions",
        },
        {
          key: "approvals-history",
          label: "History",
          href: "/approvals?tab=history",
        },
      ],
    };
  }

  const { isTa, isDeputy, isBm: isBranchManager } = access;
  const children: DdnsNavSubItem[] = [];

  if (isTa || isDeputy) {
    children.push({
      key: "approvals-needs-decision",
      label: "Needs my decision",
      href: "/approvals?tab=needs_my_decision",
    });
  }

  if (
    isActingAsBm ||
    (!isTa && isBranchManager) ||
    (!isTa && !isDeputy && hasAnyPerm("approvals.approve_level1"))
  ) {
    children.push(
      {
        key: "approvals-pending",
        label: "Pending",
        href: "/approvals?tab=pending",
      },
      {
        key: "approvals-escalated",
        label: "Escalated",
        href: "/approvals?tab=escalated",
      },
    );
  }

  if (isTa || isDeputy) {
    const payrollLocked = Boolean(deputy && !deputy.grant_payroll_final);
    children.push({
      key: "approvals-payroll-final",
      label: "Payroll final",
      href: "/approvals?tab=payroll_final",
      locked: payrollLocked,
      lockedReason: payrollLocked
        ? "Payroll final is locked by default for Deputy Approvers."
        : undefined,
    });
  }

  children.push({
    key: "approvals-history",
    label: "History",
    href: "/approvals?tab=history",
  });

  return {
    key: "approvals",
    label: access.navLabel,
    href: children[0]?.href ?? "/approvals",
    icon: "approvals",
    implemented: true,
    children,
  };
}

function resolveNavFlags(
  ctx: WorkspaceContextDto,
  selectedBranchId: string | "ALL",
) {
  const { user, tenant, organization } = ctx;
  const isTa = user.is_tenant_admin;
  const tier = (tenant?.subscription_tier ?? "TRIAL").toUpperCase();
  const status = (tenant?.status ?? "ACTIVE").toUpperCase();
  const isTrial = status === "TRIAL" || tier === "TRIAL";
  const isBasic = tier === "BASIC";
  const isActingAsBm =
    isTa &&
    user.acting_as_bm_branch_id !== null &&
    selectedBranchId === user.acting_as_bm_branch_id;
  const isBranchManager = user.roles.some(
    (r) => r.toUpperCase() === "BRANCH_MANAGER",
  );
  const perms = new Set(user.permissions);
  const hasAnyPerm: PermissionChecker = (...codes) =>
    codes.some((c) => perms.has(c));
  const moduleScopeId =
    !isTa && user.branch_id ? user.branch_id : selectedBranchId;
  const activeModules = resolveActiveModules(organization, moduleScopeId);
  const hasInventoryModule = resolveHasInventoryModule(
    organization,
    moduleScopeId,
    activeModules,
  );

  return {
    isTa,
    status,
    isTrial,
    isBasic,
    isActingAsBm,
    isBranchManager,
    isBmOrActing: isActingAsBm || (!isTa && isBranchManager),
    hasAnyPerm,
    activeModules,
    hasInventoryModule,
  };
}

function filterOperationSubItems(
  def: OperationNavDef,
  ctx: WorkspaceContextDto,
  flags: ReturnType<typeof resolveNavFlags>,
): DdnsNavSubItem[] {
  const navCtx: NavPermissionContext = {
    isTa: flags.isTa,
    isBranchManager: flags.isBmOrActing,
    hasInventoryModule: flags.hasInventoryModule,
    hasAnyPerm: flags.hasAnyPerm,
  };

  return (def.children ?? [])
    .filter((sub) => {
      if (sub.requiresInventoryModule && !flags.hasInventoryModule) {
        return false;
      }
      // PRD 02 §5.4.1 & §5.6.2: Branch Transfer is hidden on Trial
      if (
        sub.requiresBranchTransfer &&
        (flags.isTrial || !ctx.organization.ddns.can_branch_transfer)
      ) {
        return false;
      }
      if (
        sub.key === "hr-payroll" &&
        !flags.isTa &&
        flags.hasAnyPerm("hr.manage_staff") &&
        ctx.organization.ddns.branch_has_hr_or_accountant === false
      ) {
        return true;
      }
      if (sub.customPredicate) {
        return sub.customPredicate(navCtx);
      }
      return flags.isTa || flags.hasAnyPerm(...sub.permCodes);
    })
    .map((sub) => ({ key: sub.key, label: sub.label, href: sub.href }));
}

export function resolveOperationChildren(
  ctx: WorkspaceContextDto | null,
  selectedBranchId: string | "ALL",
  operationKey: string,
): DdnsNavSubItem[] {
  if (!ctx) return [];
  const def = OPERATION_NAV_DEFS.find((item) => item.key === operationKey);
  if (!def) return [];
  const flags = resolveNavFlags(ctx, selectedBranchId);
  if (def.requiresInventoryModule && !flags.hasInventoryModule) return [];
  if (!flags.isTa && !flags.hasAnyPerm(...def.permCodes)) return [];
  return filterOperationSubItems(def, ctx, flags);
}

export function hasAddonAccess(
  ctx: WorkspaceContextDto | null,
  selectedBranchId: string | "ALL",
  moduleKey: string,
): boolean {
  if (!ctx) return false;
  if ((ctx.tenant?.status ?? "").toUpperCase() === "HARD_SUSPENDED") {
    return moduleKey === "POS" && ctx.user.is_tenant_admin;
  }
  const addon = ADDON_NAV_DEFS.find((a) => a.moduleKey === moduleKey);
  if (!addon) return false;
  const flags = resolveNavFlags(ctx, selectedBranchId);
  const isLockedByPlan = flags.isBasic && !addon.allowedOnBasic;
  if (isLockedByPlan) return false;
  return (
    flags.activeModules.has(addon.moduleKey) &&
    (flags.isTa || flags.hasAnyPerm(...addon.permCodes))
  );
}

export function isPosSupervisoryDeviceManager(
  ctx: WorkspaceContextDto | null,
  selectedBranchId: string | "ALL",
): boolean {
  if (!ctx) return false;
  const flags = resolveNavFlags(ctx, selectedBranchId);
  return flags.isBmOrActing || (!flags.isTa && flags.hasAnyPerm("pos.manage_shifts"));
}

function buildOperationsItems(
  ctx: WorkspaceContextDto,
  flags: ReturnType<typeof resolveNavFlags>,
): DdnsNavItem[] {
  const items: DdnsNavItem[] = [];

  const approvalsItem = buildApprovalsNavItem(
    ctx,
    flags.isActingAsBm,
    flags.hasAnyPerm,
  );
  items.push(approvalsItem);

  for (const def of OPERATION_NAV_DEFS) {
    if (def.requiresInventoryModule && !flags.hasInventoryModule) continue;
    if (!flags.isTa && !flags.hasAnyPerm(...def.permCodes)) continue;

    const children = def.children
      ? filterOperationSubItems(def, ctx, flags)
      : undefined;

    if (def.children && (!children || children.length === 0)) {
      continue;
    }

    const href =
      children && children.length > 0 && !flags.isTa ? children[0].href : def.href;

    items.push({
      key: def.key,
      label: def.label,
      href,
      icon: def.icon,
      ...(def.badge ? { badge: def.badge } : {}),
      ...(def.implemented ? { implemented: true } : {}),
      ...(children && children.length > 0 ? { children } : {}),
    });
  }

  return items;
}

function toActiveAddonItem(
  addon: AddonNavDef,
  isBmOrActing: boolean,
): DdnsNavItem {
  if (addon.navKey === "pos") {
    const children: DdnsNavSubItem[] = POS_SUB_NAV_DEFS.filter(
      (sub) => sub.showFor === "ALL" || isBmOrActing,
    ).map((sub) => ({
      key: sub.key,
      label: sub.label,
      href: sub.href,
    }));

    return {
      key: addon.navKey,
      label: addon.label,
      href: isBmOrActing ? "/pos" : (children[0]?.href ?? "/pos"),
      icon: addon.icon,
      implemented: true,
      children,
    };
  }

  if (addon.navKey === "manufacturing") {
    return {
      key: addon.navKey,
      label: addon.label,
      href: "/manufacturing",
      icon: addon.icon,
      implemented: true,
    };
  }

  if (addon.navKey === "projects") {
    return {
      key: addon.navKey,
      label: addon.label,
      href: "/projects",
      icon: addon.icon,
      implemented: true,
      children: [
        { key: "projects-list", label: "Projects", href: "/projects" },
        { key: "projects-timesheets", label: "Timesheets", href: "/projects/timesheets" },
      ],
    };
  }

  if (addon.navKey === "crm") {
    return {
      key: addon.navKey,
      label: addon.label,
      href: "/crm",
      icon: addon.icon,
      implemented: true,
    };
  }

  if (addon.navKey === "assets") {
    return {
      key: addon.navKey,
      label: addon.label,
      href: "/assets",
      icon: addon.icon,
      implemented: true,
    };
  }

  if (addon.navKey === "channels") {
    return {
      key: addon.navKey,
      label: addon.label,
      href: "/sales-channels",
      icon: addon.icon,
      implemented: true,
    };
  }

  return {
    key: addon.navKey,
    label: addon.label,
    href: `/dashboard#${addon.navKey}`,
    icon: addon.icon,
    badge: "Sprint 3+",
  };
}

function buildAddonItems(
  isTa: boolean,
  isBasic: boolean,
  isBmOrActing: boolean,
  activeModules: Set<string>,
  hasAnyPerm: PermissionChecker,
): DdnsNavItem[] {
  const items: DdnsNavItem[] = [];

  for (const addon of ADDON_NAV_DEFS) {
    const isLockedByPlan = isBasic && !addon.allowedOnBasic;
    const isActiveInScope = activeModules.has(addon.moduleKey);

    if (isTa && isLockedByPlan) {
      items.push({
        key: addon.navKey,
        label: addon.label,
        href: "/workspace/billing",
        icon: addon.icon,
        badge: "Upgrade",
        locked: true,
        lockedReason: `${addon.label} is locked on the Basic plan. Upgrade to Business to unlock it.`,
      });
      continue;
    }

    if (
      !isLockedByPlan &&
      isActiveInScope &&
      (isTa || hasAnyPerm(...addon.permCodes))
    ) {
      items.push(toActiveAddonItem(addon, isBmOrActing));
    }
  }

  return items;
}

function buildWorkspaceItems(ctx: WorkspaceContextDto): DdnsNavItem[] {
  const quotas = ctx.tenant?.quotas;
  const branchQuotaPill =
    quotas && quotas.max_branches !== null
      ? `${quotas.active_branches}/${quotas.max_branches}`
      : undefined;

  return WORKSPACE_NAV_ITEMS.map((item) =>
    item.key === "units" && branchQuotaPill
      ? { ...item, pillLabel: branchQuotaPill }
      : { ...item },
  );
}

/**
 * Pure DDNS (Dynamic Domain Navigation System) builder implementing PRD 02 §5.2–5.4.
 */
export function buildDdnsNavigation(
  ctx: WorkspaceContextDto,
  selectedBranchId: string | "ALL",
): DdnsNavGroup[] {
  const { user } = ctx;
  const flags = resolveNavFlags(ctx, selectedBranchId);
  const normalizedRoles = user.roles.map((r) => r.toUpperCase());
  const isPureCashier =
    !flags.isTa &&
    ctx.deputy === null &&
    normalizedRoles.length === 1 &&
    normalizedRoles[0] === "CASHIER";

  // PRD 02 §5.2: Pure Cashier operates in POS local interface without ERP sidebar
  if (isPureCashier) {
    return [];
  }

  // Hard Suspended Tenant Admin is strictly locked to the recovery routes (PRD 16 §1.2)
  if (flags.status === "HARD_SUSPENDED" && flags.isTa) {
    return [
      {
        key: "WORKSPACE",
        label: "RECOVERY ROUTES",
        showViewOnlyBadge: false,
        items: [...RECOVERY_NAV_ITEMS],
      },
    ];
  }

  const operationsItems = buildOperationsItems(ctx, flags);
  const addonItems = buildAddonItems(
    flags.isTa,
    flags.isBasic,
    flags.isBmOrActing,
    flags.activeModules,
    flags.hasAnyPerm,
  );
  const showViewOnlyBadge = flags.isTa && !flags.isActingAsBm;

  const groups: DdnsNavGroup[] = [];

  if (operationsItems.length > 0) {
    // PRD 02 §5.3: View Only badge is EXCLUSIVE to Tenant Admin (hidden for all 8 branch roles & when Acting as BM)
    groups.push({
      key: "OPERATIONS",
      label: "OPERATIONS",
      showViewOnlyBadge,
      items: operationsItems,
    });
  }

  if (addonItems.length > 0) {
    groups.push({
      key: "ADD_ON_MODULES",
      label: "ADD-ON MODULES",
      showViewOnlyBadge,
      items: addonItems,
    });
  }

  // Workspace & System groups are 100% exclusive to Tenant Admin / Co-Admin (never shown to Deputy or branch roles)
  if (flags.isTa) {
    groups.push({
      key: "WORKSPACE",
      label: "WORKSPACE",
      showViewOnlyBadge: false,
      items: buildWorkspaceItems(ctx),
    });
  }

  return groups;
}
