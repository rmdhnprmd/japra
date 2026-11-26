"use client";

import { AlertTriangle, Loader2, LogIn, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { ErpHeader } from "./ErpHeader";
import { ErpSidebar } from "./ErpSidebar";
import { StructuredBlockBanner } from "./StructuredBlockBanner";
import { useWorkspaceContext } from "./WorkspaceContextProvider";
import { ErpCommandPalette } from "./header/ErpCommandPalette";
import { useStoredPreference } from "./shared/useStoredPreference";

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
  const [mobileOpen, setMobileOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [currentSearch, setCurrentSearch] = useState("");
  const [collapsedFlag, setCollapsedFlag] = useStoredPreference<"0" | "1">(
    SIDEBAR_COLLAPSED_STORAGE_KEY,
    "0",
    parseCollapsed,
  );
  const sidebarCollapsed = collapsedFlag === "1";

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

  if (loading && !context) {
    return (
      <div className="flex min-h-svh items-center justify-center bg-bg text-ink">
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-line bg-surface px-8 py-6">
          <Loader2 className="size-6 animate-spin text-accent" aria-hidden />
          <p className="text-sm font-medium text-ink">Memuat JapraERP Workspace...</p>
          <p className="font-mono text-[11px] text-muted">Verifying tenant RLS &amp; RBAC context</p>
        </div>
      </div>
    );
  }

  if (contextConflict) {
    return (
      <div className="flex min-h-svh items-center justify-center bg-bg p-6 text-ink">
        <div className="w-full max-w-lg space-y-4 rounded-2xl border border-line bg-surface p-6">
          <StructuredBlockBanner payload={contextConflict} />
          <div className="flex flex-wrap gap-2.5">
            <Link
              href="/login"
              className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[var(--cta-bg)] px-4 text-xs font-semibold text-[var(--cta-ink)]"
            >
              <LogIn className="size-3.5" aria-hidden />
              <span>Masuk Ulang</span>
            </Link>
            <button
              type="button"
              onClick={() => void refreshContext()}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-line-strong px-4 text-xs font-medium text-ink"
            >
              <RefreshCw className="size-3.5" aria-hidden />
              <span>Coba Muat Ulang</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!context) {
    return (
      <div className="flex min-h-svh items-center justify-center bg-bg p-6 text-ink">
        <div className="w-full max-w-md space-y-4 rounded-2xl border border-line bg-surface p-6 text-center">
          <AlertTriangle className="mx-auto size-7 text-warning" aria-hidden />
          <h1 className="font-display text-lg font-semibold text-ink">Sesi Workspace Tidak Ditemukan</h1>
          <p className="text-xs text-muted">
            {errorMessage ?? "Silakan masuk menggunakan akun JapraERP Anda untuk mengakses portal workspace."}
          </p>
          <div className="flex justify-center gap-2.5 pt-2">
            <Link
              href="/login"
              className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[var(--cta-bg)] px-4 text-xs font-semibold text-[var(--cta-ink)]"
            >
              <LogIn className="size-3.5" aria-hidden />
              <span>Buka Halaman Login</span>
            </Link>
            <button
              type="button"
              onClick={() => void refreshContext()}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-line-strong px-4 text-xs font-medium text-ink"
            >
              <RefreshCw className="size-3.5" aria-hidden />
              <span>Muat Ulang</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-svh bg-bg text-ink">
      <Suspense fallback={null}>
        <SearchQueryBridge onSearchChange={setCurrentSearch} />
      </Suspense>
      <ErpSidebar
        context={context}
        selectedScope={selectedScope}
        currentSearch={currentSearch}
        onSelectScope={setSelectedScope}
        onSignOut={() => void signOut()}
        collapsed={sidebarCollapsed}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <ErpHeader
          context={context}
          selectedScope={selectedScope}
          currentSearch={currentSearch}
          sidebarCollapsed={sidebarCollapsed}
          onToggleSidebar={() => setCollapsedFlag(sidebarCollapsed ? "0" : "1")}
          onOpenMobileMenu={() => setMobileOpen(true)}
          onOpenCommandPalette={() => setCommandOpen(true)}
          onRefresh={() => void refreshContext()}
        />
        <main className="flex-1 p-4 lg:p-6">
          <div className="mx-auto w-full max-w-7xl">{children}</div>
        </main>
      </div>
      {commandOpen ? (
        <ErpCommandPalette
          context={context}
          selectedScope={selectedScope}
          onSelectScope={setSelectedScope}
          onClose={() => setCommandOpen(false)}
        />
      ) : null}
    </div>
  );
}
