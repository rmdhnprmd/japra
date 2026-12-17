"use client";

import type { WorkspaceContextDto } from "@japra/api-contract";
import { usePathname } from "next/navigation";
import {
  buildDdnsNavigation,
  resolveRoleAccentVar,
  resolveScopeMeta,
  resolveSidebarStatusCard,
  type DdnsNavGroup,
} from "@/lib/workspace/ddnsNav";
import type { SelectedScope } from "./WorkspaceContextProvider";
import { ErpButton } from "./shared/forms/ErpFormPrimitives";
import { ErpDrawer } from "./shared/overlays/ErpOverlay";
import { ErpKeycap } from "./shared/ui/ErpKeycap";
import { ErpSolidIcon } from "./shared/ui/ErpSolidIcon";
import { SidebarNavGroups } from "./sidebar/SidebarNavGroups";
import { SidebarQuickTiles } from "./sidebar/SidebarQuickTiles";
import { SidebarScopeSwitcher } from "./sidebar/SidebarScopeSwitcher";
import { SidebarTenantHeader } from "./sidebar/SidebarTenantHeader";
import { SidebarUserFooter } from "./sidebar/SidebarUserFooter";
import { SidebarUtilityBar } from "./sidebar/SidebarUtilityBar";

interface ErpSidebarProps {
  context: WorkspaceContextDto;
  selectedScope: SelectedScope;
  currentSearch?: string;
  groups?: DdnsNavGroup[];
  scopeMeta?: ReturnType<typeof resolveScopeMeta>;
  onSelectScope: (scope: SelectedScope) => void;
  onOpenCommandPalette: () => void;
  onRefresh?: () => void | Promise<unknown>;
  refreshing?: boolean;
  onSignOut: () => void;
  collapsed: boolean;
  onToggleSidebar?: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

function resolveHeaderLogoUrl(
  context: WorkspaceContextDto,
  selectedScope: SelectedScope,
): string | null {
  const units = context.organization.business_units;
  const scopedUnit =
    selectedScope !== "ALL"
      ? units.find((u) => u.branches.some((b) => b.id === selectedScope))
      : !context.user.is_tenant_admin && !context.deputy && context.user.branch
        ? units.find((u) => u.id === context.user.branch?.business_unit_id)
        : undefined;
  return scopedUnit?.logo_data_url ?? context.tenant?.logo_data_url ?? null;
}

export function ErpSidebar({
  context,
  selectedScope,
  currentSearch = "",
  groups,
  scopeMeta,
  onSelectScope,
  onOpenCommandPalette,
  onRefresh,
  refreshing = false,
  onSignOut,
  collapsed,
  onToggleSidebar,
  mobileOpen,
  onCloseMobile,
}: ErpSidebarProps) {
  const pathname = usePathname();
  const resolvedGroups = groups ?? buildDdnsNavigation(context, selectedScope);
  const statusCard = resolveSidebarStatusCard(context);
  const roleAccent = resolveRoleAccentVar(context.user.roles);
  const resolvedScopeMeta = scopeMeta ?? resolveScopeMeta(context, selectedScope);
  const headerLogoUrl = resolveHeaderLogoUrl(context, selectedScope);

  function renderAside(isCollapsed: boolean, mobileDrawer = false) {
    return (
      <aside
        className={`flex h-full flex-col bg-[var(--sidebar-bg)] text-ink transition-[width] duration-200 ${
          mobileDrawer ? "w-80 border-r border-line" : isCollapsed ? "w-[68px]" : "w-[264px]"
        }`}
      >
        <SidebarTenantHeader
          tenantName={context.tenant?.display_name ?? "JapraERP"}
          logoDataUrl={headerLogoUrl}
          subscriptionTier={context.tenant?.subscription_tier ?? "TRIAL"}
          unitCount={resolvedScopeMeta.unitCount}
          branchCount={resolvedScopeMeta.branchCount}
          unitName={resolvedScopeMeta.unitName}
          branchName={resolvedScopeMeta.branchName}
          isTenantAdmin={context.user.is_tenant_admin}
          roleLabel={roleAccent.label}
          roleColorVar={roleAccent.colorVar}
          collapsed={isCollapsed}
          onToggleSidebar={mobileDrawer ? undefined : onToggleSidebar}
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

        {!isCollapsed && !mobileDrawer ? (
          <SidebarQuickTiles
            groups={resolvedGroups}
            pathname={pathname}
            currentSearch={currentSearch}
            quickNavPreferences={context.user.quick_nav_slots}
            onCloseMobile={onCloseMobile}
          />
        ) : null}

        {!isCollapsed ? (
          <div className="px-3 pb-3">
            <ErpButton
              variant="surface"
              rounded="xl"
              fullWidth
              onClick={() => {
                onCloseMobile();
                onOpenCommandPalette();
              }}
              aria-label="Open quick search"
              className="h-9 justify-between border-line bg-surface px-3 py-0 font-normal text-muted hover:border-line-strong hover:bg-surface hover:text-ink"
            >
              <span className="flex items-center gap-2">
                <ErpSolidIcon name="search" solid={false} className="size-3.5" />
                <span>Search...</span>
              </span>
              <ErpKeycap>⌘K</ErpKeycap>
            </ErpButton>
          </div>
        ) : null}

        <SidebarNavGroups
          groups={resolvedGroups}
          pathname={pathname}
          currentSearch={currentSearch}
          collapsed={isCollapsed}
          onCloseMobile={onCloseMobile}
        />

        <SidebarUtilityBar
          collapsed={isCollapsed}
          isMfaEnabled={context.user.is_mfa_enabled}
          onRefresh={onRefresh}
          refreshing={refreshing}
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

      <ErpDrawer
        open={mobileOpen}
        onClose={onCloseMobile}
        side="left"
        rootClassName="lg:hidden"
        panelClassName="h-full"
        ariaLabel="Navigation menu"
      >
        {renderAside(false, true)}
      </ErpDrawer>
    </>
  );
}
