"use client";

import type { WorkspaceContextDto } from "@japra/api-contract";
import { usePathname } from "next/navigation";
import {
  buildDdnsNavigation,
  resolveRoleAccentVar,
  resolveScopeMeta,
  resolveSidebarStatusCard,
} from "@/lib/workspace/ddnsNav";
import type { SelectedScope } from "./WorkspaceContextProvider";
import { SidebarNavGroups } from "./sidebar/SidebarNavGroups";
import { SidebarScopeSwitcher } from "./sidebar/SidebarScopeSwitcher";
import { SidebarTenantHeader } from "./sidebar/SidebarTenantHeader";
import { SidebarUserFooter } from "./sidebar/SidebarUserFooter";

interface ErpSidebarProps {
  context: WorkspaceContextDto;
  selectedScope: SelectedScope;
  currentSearch?: string;
  onSelectScope: (scope: SelectedScope) => void;
  onSignOut: () => void;
  collapsed: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function ErpSidebar({
  context,
  selectedScope,
  currentSearch = "",
  onSelectScope,
  onSignOut,
  collapsed,
  mobileOpen,
  onCloseMobile,
}: ErpSidebarProps) {
  const pathname = usePathname();
  const groups = buildDdnsNavigation(context, selectedScope);
  const statusCard = resolveSidebarStatusCard(context);
  const roleAccent = resolveRoleAccentVar(context.user.roles);
  const scopeMeta = resolveScopeMeta(context, selectedScope);

  function renderAside(isCollapsed: boolean, mobileDrawer = false) {
    return (
      <aside
        className={`flex h-full flex-col border-r border-line bg-[var(--sidebar-bg)] text-ink transition-[width] duration-200 ${
          mobileDrawer ? "w-80" : isCollapsed ? "w-[68px]" : "w-[272px]"
        }`}
      >
        <SidebarTenantHeader
          tenantName={context.tenant?.display_name ?? "JapraERP"}
          subscriptionTier={context.tenant?.subscription_tier ?? "TRIAL"}
          unitCount={scopeMeta.unitCount}
          branchCount={scopeMeta.branchCount}
          unitName={scopeMeta.unitName}
          branchName={scopeMeta.branchName}
          isTenantAdmin={context.user.is_tenant_admin}
          roleLabel={roleAccent.label}
          roleColorVar={roleAccent.colorVar}
          collapsed={isCollapsed}
          onCloseMobile={onCloseMobile}
        />

        {!isCollapsed ? (
          <SidebarScopeSwitcher
            context={context}
            selectedScope={selectedScope}
            statusCard={statusCard}
            onSelectScope={onSelectScope}
            onCloseMobile={onCloseMobile}
          />
        ) : null}

        <SidebarNavGroups
          groups={groups}
          pathname={pathname}
          currentSearch={currentSearch}
          roleAccentColorVar={roleAccent.colorVar}
          collapsed={isCollapsed}
          onCloseMobile={onCloseMobile}
        />

        <SidebarUserFooter
          user={context.user}
          roleLabel={roleAccent.label}
          pathname={pathname}
          collapsed={isCollapsed}
          onCloseMobile={onCloseMobile}
          onSignOut={onSignOut}
        />
      </aside>
    );
  }

  return (
    <>
      <div className="hidden lg:sticky lg:top-0 lg:block lg:h-svh lg:shrink-0">
        {renderAside(collapsed)}
      </div>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[var(--overlay-backdrop)] backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden
          />
          <div className="relative z-10 h-full">{renderAside(false, true)}</div>
        </div>
      ) : null}
    </>
  );
}
