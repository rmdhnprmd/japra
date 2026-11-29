"use client";

import type { WorkspaceContextDto } from "@japra/api-contract";
import { Store } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  buildDdnsNavigation,
  resolveErpBreadcrumb,
  resolveScopeMeta,
} from "@/lib/workspace/ddnsNav";
import { useErpShellActions } from "./ErpShellActionsContext";
import type { SelectedScope } from "./WorkspaceContextProvider";
import { ErpNotificationsMenu } from "./header/ErpNotificationsMenu";
import { ErpThemeToggle } from "./header/ErpThemeToggle";
import { ErpSolidIcon } from "./shared/ErpSolidIcon";

interface ErpHeaderProps {
  context: WorkspaceContextDto;
  selectedScope: SelectedScope;
  currentSearch?: string;
  onOpenMobileMenu: () => void;
}

export function ErpHeader({
  context,
  selectedScope,
  currentSearch = "",
  onOpenMobileMenu,
}: ErpHeaderProps) {
  const pathname = usePathname();
  const { isHeaderCompact } = useErpShellActions();
  const groups = buildDdnsNavigation(context, selectedScope);
  const breadcrumb = resolveErpBreadcrumb(groups, pathname, currentSearch);
  const scopeMeta = resolveScopeMeta(context, selectedScope);

  return (
    <header
      data-compact={isHeaderCompact ? "true" : "false"}
      className="erp-topbar flex h-14 shrink-0 items-center justify-between gap-3 border-b border-line bg-[var(--glass)] px-[var(--erp-frame-px)] backdrop-blur-md transition-shadow duration-200 lg:static lg:z-auto lg:h-14 lg:border-b-0 lg:bg-transparent lg:pt-3 lg:backdrop-blur-none"
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="inline-flex size-8 items-center justify-center rounded-xl border border-line bg-surface text-muted hover:text-ink lg:hidden"
        >
          <ErpSolidIcon name="menu" solid={false} className="size-4" />
        </button>

        <nav aria-label="Breadcrumb" className="hidden min-w-0 items-center gap-2 text-[12.5px] sm:flex">
          <Link
            href="/dashboard"
            aria-label="Dashboard home"
            className="inline-flex items-center text-ink transition hover:opacity-75"
          >
            <ErpSolidIcon name="home" solid className="size-3.5" />
          </Link>
          <span className="text-muted/60" aria-hidden>
            /
          </span>
          <span className="truncate text-muted">{breadcrumb.parentLabel}</span>
          <span className="text-muted/60" aria-hidden>
            /
          </span>
          <span className="truncate font-medium text-ink">{breadcrumb.currentLabel}</span>
        </nav>

        <div className="inline-flex min-w-0 items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-1 text-[11px] font-medium text-ink sm:hidden">
          <Store className="size-3 shrink-0 text-accent" aria-hidden />
          <span className="truncate">{scopeMeta.scopeShortLabel}</span>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2 lg:hidden">
        <ErpNotificationsMenu placement="header" />
        <ErpThemeToggle variant="bordered" />
      </div>
    </header>
  );
}
