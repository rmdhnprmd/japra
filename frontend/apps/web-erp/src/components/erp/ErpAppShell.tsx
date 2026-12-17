"use client";

import { notify } from "@japra/ui/toast";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import {
  buildDdnsNavigation,
  resolveScopeMeta,
  resolveTopSystemBanners,
} from "@/lib/workspace/ddnsNav";
import { ErpHeader } from "./ErpHeader";
import { ErpShellActionsProvider } from "./ErpShellActionsContext";
import {
  ErpShellConflictState,
  ErpShellLoadingState,
  ErpShellUnavailableState,
} from "./ErpShellStatusStates";
import { ErpSidebar } from "./ErpSidebar";
import { useWorkspaceContext } from "./WorkspaceContextProvider";
import { ErpCommandPalette } from "./header/command-palette/ErpCommandPalette";
import { TopSystemBannerBar } from "./header/TopSystemBannerBar";
import { ErpMobileBottomNav } from "./mobile/ErpMobileBottomNav";
import { useStoredPreference } from "./shared/hooks/useStoredPreference";
import { useErpShellLayoutOffsets } from "./useErpShellLayoutOffsets";

const SIDEBAR_COLLAPSED_STORAGE_KEY = "japra:erp:sidebar-collapsed";

function parseCollapsed(raw: string | null): "0" | "1" {
  return raw === "1" ? "1" : "0";
}

function SearchQueryBridge({ onSearchChange }: { onSearchChange: (search: string) => void }) {
  const searchParams = useSearchParams();
  const serialized = searchParams.toString();

  useEffect(() => {
    onSearchChange(serialized ? `?${serialized}` : "");
  }, [serialized, onSearchChange]);

  return null;
}

export function ErpAppShell({ children }: { children: React.ReactNode }) {
  const {
    context,
    loading,
    errorMessage,
    contextConflict,
    selectedScope,
    setSelectedScope,
    refreshContext,
    signOut,
  } = useWorkspaceContext();
  const pathname = usePathname();
  const hasContext = Boolean(context);
  const {
    scrollContainerRef,
    mobileTopBarRef,
    bannerRef,
    mainRef,
    isHeaderCompact,
  } = useErpShellLayoutOffsets(hasContext, pathname);

  const [mobileOpen, setMobileOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [currentSearch, setCurrentSearch] = useState("");
  const [collapsedFlag, setCollapsedFlag] = useStoredPreference<"0" | "1">(
    SIDEBAR_COLLAPSED_STORAGE_KEY,
    "0",
    parseCollapsed,
  );
  const sidebarCollapsed = collapsedFlag === "1";

  const openCommandPalette = useCallback(() => setCommandOpen(true), []);
  const openMobileMenu = useCallback(() => setMobileOpen(true), []);
  const shellActionsValue = useMemo(
    () => ({ openCommandPalette, isHeaderCompact }),
    [openCommandPalette, isHeaderCompact],
  );
  const navGroups = useMemo(
    () => (context ? buildDdnsNavigation(context, selectedScope) : []),
    [context, selectedScope],
  );
  const scopeMeta = useMemo(
    () => (context ? resolveScopeMeta(context, selectedScope) : null),
    [context, selectedScope],
  );

  async function handleRefresh(): Promise<boolean> {
    setRefreshing(true);
    try {
      const ok = await refreshContext();
      if (!ok) {
        notify.error("Failed to refresh workspace context.", {
          id: "erp-workspace-refresh",
        });
      }
      return ok;
    } finally {
      setRefreshing(false);
    }
  }

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  if (loading && !context) return <ErpShellLoadingState />;
  if (contextConflict) {
    return (
      <ErpShellConflictState
        conflict={contextConflict}
        onRefresh={() => void refreshContext()}
      />
    );
  }
  if (!context) {
    return (
      <ErpShellUnavailableState
        errorMessage={errorMessage}
        onRefresh={() => void refreshContext()}
      />
    );
  }

  return (
    <ErpShellActionsProvider value={shellActionsValue}>
      <div className="flex min-h-svh bg-[var(--sidebar-bg)] text-ink lg:h-svh lg:overflow-hidden">
        <Suspense fallback={null}>
          <SearchQueryBridge onSearchChange={setCurrentSearch} />
        </Suspense>
        <ErpSidebar
          context={context}
          selectedScope={selectedScope}
          currentSearch={currentSearch}
          groups={navGroups}
          scopeMeta={scopeMeta ?? undefined}
          onSelectScope={setSelectedScope}
          onOpenCommandPalette={openCommandPalette}
          onRefresh={handleRefresh}
          refreshing={refreshing}
          onSignOut={() => void signOut()}
          collapsed={sidebarCollapsed}
          onToggleSidebar={() => setCollapsedFlag(sidebarCollapsed ? "0" : "1")}
          mobileOpen={mobileOpen}
          onCloseMobile={() => setMobileOpen(false)}
        />
        <div
          ref={scrollContainerRef}
          data-erp-scroll-container=""
          className="erp-hero-surface relative flex min-w-0 flex-1 flex-col [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:my-2.5 lg:mr-2.5 lg:h-[calc(100svh-1.25rem)] lg:overflow-y-auto lg:overflow-x-clip lg:rounded-[20px] lg:border lg:border-line lg:shadow-[var(--shadow-frame)]"
        >
          <div ref={mobileTopBarRef} className="sticky top-0 z-30 shrink-0 lg:contents">
            <div ref={bannerRef} className="lg:sticky lg:top-0 lg:z-30 lg:shrink-0">
              <TopSystemBannerBar banners={resolveTopSystemBanners(context)} />
            </div>
            <ErpHeader
              context={context}
              selectedScope={selectedScope}
              currentSearch={currentSearch}
              groups={navGroups}
              scopeMeta={scopeMeta ?? undefined}
            />
          </div>
          <main ref={mainRef} className="flex-1 px-[var(--erp-frame-px)] pt-0 pb-24 lg:pb-7">
            {children}
          </main>
        </div>
        <ErpMobileBottomNav
          context={context}
          selectedScope={selectedScope}
          mobileMenuOpen={mobileOpen}
          onOpenMobileMenu={openMobileMenu}
        />
        <ErpCommandPalette
          open={commandOpen}
          context={context}
          selectedScope={selectedScope}
          onSelectScope={setSelectedScope}
          onClose={() => setCommandOpen(false)}
        />
      </div>
    </ErpShellActionsProvider>
  );
}
