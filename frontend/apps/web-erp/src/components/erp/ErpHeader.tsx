"use client";

import type { WorkspaceContextDto } from "@japra/api-contract";
import {
  ChevronRight,
  Clock,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  Search,
  Shield,
  ShieldCheck,
  Store,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  buildDdnsNavigation,
  resolveErpBreadcrumb,
  resolveScopeMeta,
  resolveTopSystemBanners,
} from "@/lib/workspace/ddnsNav";
import type { SelectedScope } from "./WorkspaceContextProvider";
import { ErpThemeToggle } from "./header/ErpThemeToggle";
import { TopSystemBannerBar } from "./header/TopSystemBannerBar";

interface ErpHeaderProps {
  context: WorkspaceContextDto;
  selectedScope: SelectedScope;
  currentSearch?: string;
  sidebarCollapsed: boolean;
  onToggleSidebar: () => void;
  onOpenMobileMenu: () => void;
  onOpenCommandPalette: () => void;
  onRefresh: () => void;
}

export function ErpHeader({
  context,
  selectedScope,
  currentSearch = "",
  sidebarCollapsed,
  onToggleSidebar,
  onOpenMobileMenu,
  onOpenCommandPalette,
  onRefresh,
}: ErpHeaderProps) {
  const pathname = usePathname();
  const banners = resolveTopSystemBanners(context);
  const groups = buildDdnsNavigation(context, selectedScope);
  const breadcrumb = resolveErpBreadcrumb(groups, pathname, currentSearch);
  const scopeMeta = resolveScopeMeta(context, selectedScope);

  return (
    <div className="sticky top-0 z-30">
      <TopSystemBannerBar banners={banners} />

      <header className="flex h-14 items-center justify-between gap-3 border-b border-line bg-[var(--glass)] px-4 backdrop-blur-md lg:px-6">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={onToggleSidebar}
            aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="hidden size-8 items-center justify-center rounded-lg border border-line bg-surface text-muted transition hover:border-line-strong hover:text-ink lg:inline-flex"
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="size-4" aria-hidden />
            ) : (
              <PanelLeftClose className="size-4" aria-hidden />
            )}
          </button>

          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            className="inline-flex size-8 items-center justify-center rounded-lg border border-line bg-surface text-muted hover:text-ink lg:hidden"
          >
            <Menu className="size-4" aria-hidden />
          </button>

          <span className="hidden h-4 w-px bg-line sm:inline-block" aria-hidden />

          {/* Desktop breadcrumb trail (CMP Topbar v1.1) */}
          <nav
            aria-label="Breadcrumb"
            className="hidden min-w-0 items-center gap-1.5 text-[13px] sm:flex"
          >
            <span className="truncate text-muted">{breadcrumb.parentLabel}</span>
            <ChevronRight className="size-3.5 shrink-0 text-muted/70" aria-hidden />
            <span className="truncate font-semibold text-ink">{breadcrumb.currentLabel}</span>
          </nav>

          {/* Mobile compact context pill (CMP Topbar v1.1 - Mobile) */}
          <div className="inline-flex min-w-0 items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-1 text-[11px] font-medium text-ink sm:hidden">
            <Store className="size-3 shrink-0 text-muted" aria-hidden />
            <span className="truncate">
              {scopeMeta.scopeShortLabel} · {scopeMeta.timezoneAbbr}
            </span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {/* Command Search ⌘K */}
          <button
            type="button"
            onClick={onOpenCommandPalette}
            title="Quick navigation & branch switch (⌘K)"
            aria-label="Quick search"
            className="inline-flex h-8 items-center gap-2 rounded-lg border border-line bg-surface px-2.5 text-xs text-muted transition hover:border-line-strong hover:text-ink md:w-52 md:justify-between"
          >
            <span className="flex items-center gap-2">
              <Search className="size-3.5 shrink-0" aria-hidden />
              <span className="hidden md:inline">Type to search...</span>
            </span>
            <kbd className="hidden rounded border border-line bg-surface-2 px-1.5 py-0.5 font-mono text-[10px] text-muted md:inline">
              ⌘K
            </kbd>
          </button>

          {/* Timezone Chip */}
          <span
            title={`${scopeMeta.scopeLabel} · ${scopeMeta.timezone} · SoD: ${context.tenant?.sod_profile ?? "STRICT"}`}
            className="hidden h-8 items-center gap-1.5 rounded-lg border border-[var(--timezone-border)] bg-[var(--timezone-bg)] px-2.5 font-mono text-[11px] font-medium text-[var(--timezone-ink)] md:inline-flex"
          >
            <Clock className="size-3 shrink-0" aria-hidden />
            <span>{scopeMeta.timezoneAbbr}</span>
          </span>

          {/* 2FA Status Pill */}
          <Link
            href="/profile/security"
            title={`SoD: ${context.tenant?.sod_profile ?? "STRICT"} · Tier: ${context.tenant?.subscription_tier ?? "TRIAL"}`}
            className={`hidden h-8 items-center gap-1.5 rounded-lg border px-2.5 font-mono text-[10.5px] transition sm:inline-flex ${
              context.user.is_mfa_enabled
                ? "border-positive/35 bg-tint-mint text-[var(--tint-ink-mint)]"
                : "border-warning/35 bg-tint-peach text-[var(--tint-ink-peach)] hover:opacity-90"
            }`}
          >
            {context.user.is_mfa_enabled ? (
              <>
                <ShieldCheck className="size-3" aria-hidden />
                <span>2FA</span>
              </>
            ) : (
              <>
                <Shield className="size-3" aria-hidden />
                <span>2FA Off</span>
              </>
            )}
          </Link>

          <button
            type="button"
            onClick={onRefresh}
            title="Refresh workspace context"
            aria-label="Refresh workspace context"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 text-xs font-medium text-muted transition hover:border-line-strong hover:text-ink"
          >
            <RefreshCw className="size-3.5" aria-hidden />
            <span className="hidden xl:inline">Sync</span>
          </button>

          <span className="h-4 w-px bg-line" aria-hidden />

          <ErpThemeToggle />
        </div>
      </header>
    </div>
  );
}
