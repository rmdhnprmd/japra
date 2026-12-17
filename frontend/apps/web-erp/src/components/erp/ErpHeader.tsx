"use client";

import type { WorkspaceContextDto } from "@japra/api-contract";
import { Store } from "lucide-react";
import { usePathname } from "next/navigation";
import {
  buildDdnsNavigation,
  resolveErpBreadcrumb,
  resolveScopeMeta,
  type DdnsNavGroup,
} from "@/lib/workspace/ddnsNav";
import { useErpShellActions } from "./ErpShellActionsContext";
import type { SelectedScope } from "./WorkspaceContextProvider";
import { ErpHeaderBreadcrumb } from "./header/ErpHeaderBreadcrumb";
import { ErpNotificationsMenu } from "./header/notifications/ErpNotificationsMenu";
import { ErpThemeToggle } from "./header/ErpThemeToggle";
import { TimezoneClockBadge } from "./shared/navigation/TimezoneClockBadge";
import { ErpStatusBadge } from "./shared/ui/ErpStatusBadge";

interface ErpHeaderProps {
  context: WorkspaceContextDto;
  selectedScope: SelectedScope;
  currentSearch?: string;
  groups?: DdnsNavGroup[];
  scopeMeta?: ReturnType<typeof resolveScopeMeta>;
}

export function ErpHeader({
  context,
  selectedScope,
  currentSearch = "",
  groups,
  scopeMeta,
}: ErpHeaderProps) {
  const pathname = usePathname();
  const { isHeaderCompact } = useErpShellActions();
  const resolvedGroups = groups ?? buildDdnsNavigation(context, selectedScope);
  const breadcrumb = resolveErpBreadcrumb(resolvedGroups, pathname, currentSearch);
  const resolvedScopeMeta = scopeMeta ?? resolveScopeMeta(context, selectedScope);
  const sodProfile = context.tenant?.sod_profile ?? "STRICT";

  return (
    <header
      data-compact={isHeaderCompact ? "true" : "false"}
      className="erp-topbar flex h-14 shrink-0 items-center justify-between gap-3 border-b border-line bg-[var(--glass)] px-[var(--erp-frame-px)] backdrop-blur-md transition-shadow duration-200 lg:static lg:z-auto lg:h-14 lg:border-b-0 lg:bg-transparent lg:pt-3 lg:backdrop-blur-none"
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <ErpHeaderBreadcrumb breadcrumb={breadcrumb} />

        <ErpStatusBadge
          tone="neutral"
          mono={false}
          className="min-w-0 gap-1.5 bg-surface py-1 text-[11px] font-medium sm:hidden"
        >
          <Store className="size-3 shrink-0 text-accent" aria-hidden />
          <span className="truncate">{resolvedScopeMeta.scopeShortLabel}</span>
        </ErpStatusBadge>
      </div>

      <TimezoneClockBadge
        timezone={resolvedScopeMeta.timezone}
        timezoneAbbr={resolvedScopeMeta.timezoneAbbr}
        compact
        title={`${resolvedScopeMeta.scopeLabel} · ${resolvedScopeMeta.timezone} · SoD: ${sodProfile}`}
        className="hidden lg:inline-flex"
      />

      <div className="flex shrink-0 items-center gap-2 lg:hidden">
        <ErpNotificationsMenu placement="header" />
        <ErpThemeToggle variant="bordered" />
      </div>
    </header>
  );
}
