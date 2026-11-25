import type { WorkspaceContextDto } from "@japra/api-contract";
import {
  ADDON_NAV_DEFS,
  DEFAULT_ROLE_ACCENT,
  OPERATION_NAV_DEFS,
  RECOVERY_NAV_ITEMS,
  ROLE_ACCENT_RULES,
  WORKSPACE_NAV_ITEMS,
  type AddonNavDef,
} from "./config";
import type { DdnsNavGroup, DdnsNavItem } from "./types";

type PermissionChecker = (...codes: readonly string[]) => boolean;

/**
 * Resolves the canonical role accent color variable defined in tokens.css (PRD 08 & Gate 3).
 */
export function resolveRoleAccentVar(roles: string[]): { label: string; colorVar: string } {
  const roleSet = new Set(roles.map((r) => r.toUpperCase()));
  const matched = ROLE_ACCENT_RULES.find((rule) => roleSet.has(rule.role));
  return matched ? { label: matched.label, colorVar: matched.colorVar } : { ...DEFAULT_ROLE_ACCENT };
}

function resolveActiveModules(
  organization: WorkspaceContextDto["organization"],
  selectedBranchId: string | "ALL",
): Set<string> {
  if (selectedBranchId === "ALL") {
    return new Set(organization.ddns.union_active_modules.map((m) => m.toUpperCase()));
  }

  const branch = organization.business_units
    .flatMap((unit) => unit.branches)
    .find((b) => b.id === selectedBranchId);

  return new Set((branch?.active_modules ?? []).map((m) => m.toUpperCase()));
}

function buildOperationsItems(
  ctx: WorkspaceContextDto,
  isTa: boolean,
  hasAnyPerm: PermissionChecker,
): DdnsNavItem[] {
  const { deputy, organization } = ctx;
  const items: DdnsNavItem[] = [];

  if (isTa || deputy !== null || hasAnyPerm("approvals.view", "approvals.approve_level1")) {
    const payrollLocked = Boolean(deputy && !deputy.grant_payroll_final);
    items.push({
      key: "approvals",
      label: payrollLocked ? "Approvals (Payroll Locked)" : "Approvals",
      href: "/approvals",
      icon: "approvals",
      implemented: true,
      locked: payrollLocked,
      lockedReason: payrollLocked
        ? "Submenu Payroll final terkunci secara bawaan untuk Deputy Approver (PRD 02 §5.2)."
        : undefined,
    });
  }

  for (const def of OPERATION_NAV_DEFS) {
    if (!isTa && !hasAnyPerm(...def.permCodes)) continue;

    const label =
      def.key === "inventory" && organization.ddns.can_branch_transfer
        ? "Inventory & Transfers"
        : def.label;

    const children = def.children
      ?.filter((sub) => {
        if (sub.requiresBranchTransfer && !organization.ddns.can_branch_transfer) {
          return false;
        }
        if (
          sub.key === "hr-payroll" &&
          !isTa &&
          hasAnyPerm("hr.manage_staff") &&
          organization.ddns.branch_has_hr_or_accountant === false
        ) {
          return true;
        }
        return isTa || hasAnyPerm(...sub.permCodes);
      })
      .map((sub) => ({ key: sub.key, label: sub.label, href: sub.href }));

    const fallbackHref =
      def.key === "purchasing" &&
      !isTa &&
      hasAnyPerm("purchasing.receive_grn") &&
      !hasAnyPerm("purchasing.view", "purchasing.create_po", "purchasing.verify_3way")
        ? "/purchasing/grn"
        : def.key === "sales" &&
            !isTa &&
            hasAnyPerm("sales.create_invoice", "sales.verify_ar") &&
            !hasAnyPerm("sales.create_order")
          ? "/sales/invoices"
          : def.href;

    const href = children && children.length > 0 && !isTa ? children[0].href : fallbackHref;

    items.push({
      key: def.key,
      label,
      href,
      icon: def.icon,
      ...(def.badge ? { badge: def.badge } : {}),
      ...(def.implemented ? { implemented: true } : {}),
      ...(children && children.length > 0 ? { children } : {}),
    });
  }

  return items;
}

function toActiveAddonItem(addon: AddonNavDef): DdnsNavItem {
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
        lockedReason: `Modul ${addon.label} terkunci pada paket Basic. Tingkatkan ke paket Business untuk mengaktifkan.`,
      });
      continue;
    }

    if (!isLockedByPlan && isActiveInScope && (isTa || hasAnyPerm(...addon.permCodes))) {
      items.push(toActiveAddonItem(addon));
    }
  }

  return items;
}

/**
 * Pure DDNS (Dynamic Domain Navigation System) builder implementing PRD 02 §5.2–5.4.
 */
export function buildDdnsNavigation(
  ctx: WorkspaceContextDto,
  selectedBranchId: string | "ALL",
): DdnsNavGroup[] {
  const { user, tenant, organization } = ctx;
  const isTa = user.is_tenant_admin;
  const tier = (tenant?.subscription_tier ?? "TRIAL").toUpperCase();
  const status = (tenant?.status ?? "ACTIVE").toUpperCase();
  const isBasic = tier === "BASIC";
  const isActingAsBm =
    isTa && user.acting_as_bm_branch_id !== null && selectedBranchId === user.acting_as_bm_branch_id;

  // Hard Suspended Tenant Admin is strictly locked to the recovery routes (PRD 16 §1.2)
  if (status === "HARD_SUSPENDED" && isTa) {
    return [
      {
        key: "WORKSPACE",
        label: "RECOVERY ROUTES",
        showViewOnlyBadge: false,
        items: [...RECOVERY_NAV_ITEMS],
      },
    ];
  }

  const perms = new Set(user.permissions);
  const hasAnyPerm: PermissionChecker = (...codes) => codes.some((c) => perms.has(c));
  const activeModules = resolveActiveModules(organization, selectedBranchId);

  const operationsItems = buildOperationsItems(ctx, isTa, hasAnyPerm);
  const addonItems = buildAddonItems(isTa, isBasic, activeModules, hasAnyPerm);
  const showViewOnlyBadge = isTa && !isActingAsBm;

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
  if (isTa) {
    groups.push({
      key: "WORKSPACE",
      label: "WORKSPACE",
      showViewOnlyBadge: false,
      items: [...WORKSPACE_NAV_ITEMS],
    });
  }

  return groups;
}
