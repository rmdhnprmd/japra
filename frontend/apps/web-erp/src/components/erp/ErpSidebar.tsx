"use client";

import type { WorkspaceContextDto } from "@japra/api-contract";
import {
  Activity,
  BarChart3,
  Briefcase,
  Building2,
  CheckSquare,
  CreditCard,
  Factory,
  KeyRound,
  LayoutDashboard,
  Lock,
  LogOut,
  MonitorSmartphone,
  Package,
  Settings,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Store,
  Users,
  Wallet,
  Wrench,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  buildDdnsNavigation,
  resolveRoleAccentVar,
  resolveSidebarStatusCard,
  type DdnsNavItem,
} from "@/lib/workspace/ddnsNav";
import type { SelectedScope } from "./WorkspaceContextProvider";

interface ErpSidebarProps {
  context: WorkspaceContextDto;
  selectedScope: SelectedScope;
  onSelectScope: (scope: SelectedScope) => void;
  onSignOut: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

function NavIcon({ name }: { name: DdnsNavItem["icon"] }) {
  const cls = "size-4 shrink-0";
  switch (name) {
    case "approvals":
      return <CheckSquare className={cls} aria-hidden />;
    case "dashboard":
      return <LayoutDashboard className={cls} aria-hidden />;
    case "sales":
      return <BarChart3 className={cls} aria-hidden />;
    case "purchasing":
      return <ShoppingCart className={cls} aria-hidden />;
    case "inventory":
      return <Package className={cls} aria-hidden />;
    case "finance":
      return <Wallet className={cls} aria-hidden />;
    case "hr":
      return <Users className={cls} aria-hidden />;
    case "pos":
      return <MonitorSmartphone className={cls} aria-hidden />;
    case "manufacturing":
      return <Factory className={cls} aria-hidden />;
    case "projects":
      return <Briefcase className={cls} aria-hidden />;
    case "crm":
      return <ShoppingBag className={cls} aria-hidden />;
    case "assets":
      return <Wrench className={cls} aria-hidden />;
    case "channels":
      return <Store className={cls} aria-hidden />;
    case "units":
      return <Building2 className={cls} aria-hidden />;
    case "members":
      return <Users className={cls} aria-hidden />;
    case "roles":
      return <KeyRound className={cls} aria-hidden />;
    case "controls":
      return <ShieldCheck className={cls} aria-hidden />;
    case "billing":
      return <CreditCard className={cls} aria-hidden />;
    case "audit":
      return <Activity className={cls} aria-hidden />;
    default:
      return <Settings className={cls} aria-hidden />;
  }
}

export function ErpSidebar({
  context,
  selectedScope,
  onSelectScope,
  onSignOut,
  mobileOpen,
  onCloseMobile,
}: ErpSidebarProps) {
  const pathname = usePathname();
  const groups = buildDdnsNavigation(context, selectedScope);
  const statusCard = resolveSidebarStatusCard(context);
  const roleAccent = resolveRoleAccentVar(context.user.roles);

  const canSwitchScope = context.user.is_tenant_admin || context.deputy !== null;

  const sidebarContent = (
    <aside className="flex h-full w-72 flex-col border-r border-line bg-surface text-ink">
      {/* Brand + Role accent strip */}
      <div className="flex items-center justify-between border-b border-line px-4 py-3.5">
        <Link href="/dashboard" className="flex items-center gap-2.5">
          <span
            className="flex size-8 items-center justify-center rounded-lg border border-line-strong bg-bg font-mono text-xs font-bold"
            style={{ color: roleAccent.colorVar }}
          >
            JE
          </span>
          <div className="min-w-0">
            <p className="truncate font-display text-sm font-semibold text-ink">
              {context.tenant?.display_name ?? "JapraERP"}
            </p>
            <p className="flex items-center gap-1.5 text-[11px] text-muted">
              <span
                className="inline-block size-2 rounded-full"
                style={{ backgroundColor: roleAccent.colorVar }}
              />
              <span className="truncate">{roleAccent.label}</span>
            </p>
          </div>
        </Link>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="rounded-lg p-1.5 text-muted hover:bg-surface-2 hover:text-ink lg:hidden"
        >
          <X className="size-4" />
        </button>
      </div>

      {/* Context Switcher (PRD 02 §5.3) */}
      <div className="border-b border-line px-3.5 py-3">
        <label htmlFor="erp-context-switcher" className="mb-1.5 block font-mono text-[10px] uppercase tracking-wider text-muted">
          {context.user.is_tenant_admin ? "Workspace Scope" : "Assigned Branch"}
        </label>
        {canSwitchScope ? (
          <select
            id="erp-context-switcher"
            value={selectedScope}
            onChange={(e) => onSelectScope(e.target.value)}
            className="w-full rounded-lg border border-line-strong bg-bg px-2.5 py-2 text-xs font-medium text-ink focus:border-accent focus:outline-none"
          >
            <option value="ALL">All business units ({context.organization.business_units.length})</option>
            {context.organization.business_units.map((unit) => (
              <optgroup key={unit.id} label={`${unit.name} (${unit.unit_type})`}>
                {unit.branches.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    Viewing: {unit.name} &gt; {branch.name} ({branch.code})
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        ) : (
          <div className="rounded-lg border border-line bg-bg/70 px-3 py-2 text-xs">
            <p className="font-medium text-ink">{context.user.branch?.name ?? "Unassigned Branch"}</p>
            <p className="font-mono text-[10.5px] text-muted">
              {context.user.branch?.code ?? "—"} · {context.user.branch?.timezone ?? context.tenant?.default_timezone}
            </p>
          </div>
        )}

        {/* Max 1 Sidebar Status Card (PRD 02 §5.3 Banner Stacking) */}
        {statusCard ? (
          <div
            className={`mt-2.5 rounded-lg border p-2.5 text-[11px] leading-snug ${
              statusCard.tone === "hard_suspended"
                ? "border-danger-border bg-danger-soft text-danger-ink"
                : statusCard.tone === "suspended"
                  ? "border-warning/40 bg-tint-peach/80 text-[var(--tint-ink-peach)]"
                  : statusCard.tone === "deputy"
                    ? "border-accent/40 bg-tint-lavender/70 text-[var(--tint-ink-lavender)]"
                    : "border-warning/30 bg-bg/80 text-warning"
            }`}
          >
            <p className="font-semibold">{statusCard.title}</p>
            <p className="mt-0.5 opacity-85">{statusCard.subtitle}</p>
            {statusCard.ctaLabel && statusCard.ctaHref ? (
              <Link
                href={statusCard.ctaHref}
                onClick={onCloseMobile}
                className="mt-2 inline-flex items-center rounded-md bg-white/10 px-2 py-1 text-[10.5px] font-semibold text-ink transition hover:bg-white/20"
              >
                {statusCard.ctaLabel}
              </Link>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* DDNS Navigation Groups */}
      <nav aria-label="Primary Workspace Navigation" className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {groups.map((group) => (
          <div key={group.key}>
            <div className="mb-1.5 flex items-center justify-between px-2">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-muted">
                {group.label}
              </span>
              {group.showViewOnlyBadge ? (
                <span className="rounded-full border border-line bg-bg px-2 py-0.5 font-mono text-[9.5px] font-medium text-muted">
                  View Only
                </span>
              ) : null}
            </div>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const sectionPrefix =
                  item.key === "inventory"
                    ? "/inventory"
                    : item.key === "purchasing"
                      ? "/purchasing"
                      : item.key === "sales"
                        ? "/sales"
                        : item.key === "finance"
                          ? "/finance"
                          : item.href;
                const isActive =
                  item.implemented &&
                  (pathname === item.href ||
                    (sectionPrefix !== "/dashboard" && pathname.startsWith(sectionPrefix)));

                return (
                  <li key={item.key}>
                    <Link
                      href={item.href}
                      onClick={onCloseMobile}
                      title={item.lockedReason}
                      className={`group flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors ${
                        isActive
                          ? "bg-accent-soft text-ink"
                          : item.locked
                            ? "text-muted/75 hover:bg-surface-2/60"
                            : "text-muted hover:bg-surface-2 hover:text-ink"
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <span style={isActive ? { color: roleAccent.colorVar } : undefined}>
                          <NavIcon name={item.icon} />
                        </span>
                        <span className="truncate">{item.label}</span>
                      </span>
                      <span className="flex shrink-0 items-center gap-1">
                        {item.locked ? <Lock className="size-3 text-muted" aria-hidden /> : null}
                        {item.badge === "Upgrade" ? (
                          <span className="rounded-full border border-line-strong bg-bg px-1.5 py-0.5 font-mono text-[9.5px] text-muted">
                            Upgrade
                          </span>
                        ) : item.badge ? (
                          <span className="rounded bg-bg/80 px-1.5 py-0.5 font-mono text-[9px] text-muted/70">
                            {item.badge}
                          </span>
                        ) : null}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Bottom Avatar + Profile > Security + Logout (PRD 02 §5.2 item 6) */}
      <div className="border-t border-line p-3">
        <div className="flex items-center justify-between gap-2 rounded-xl border border-line bg-bg/60 p-2.5">
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-ink">{context.user.full_name}</p>
            <p className="truncate font-mono text-[10.5px] text-muted">
              {context.user.email ?? context.user.staff_id ?? context.user.username}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <Link
              href="/profile/security"
              onClick={onCloseMobile}
              title="Profile > Security"
              className={`rounded-lg p-1.5 transition ${
                pathname === "/profile/security"
                  ? "bg-accent-soft text-accent"
                  : "text-muted hover:bg-surface-2 hover:text-ink"
              }`}
            >
              <Settings className="size-4" aria-hidden />
            </Link>
            <button
              type="button"
              onClick={onSignOut}
              title="Sign Out"
              className="rounded-lg p-1.5 text-muted transition hover:bg-danger-soft hover:text-danger"
            >
              <LogOut className="size-4" aria-hidden />
            </button>
          </div>
        </div>
      </div>
    </aside>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <div className="hidden lg:block lg:shrink-0">{sidebarContent}</div>

      {/* Mobile slide-over drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden
          />
          <div className="relative z-10 h-full">{sidebarContent}</div>
        </div>
      ) : null}
    </>
  );
}

