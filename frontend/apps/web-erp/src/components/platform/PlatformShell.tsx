"use client";

import type { PlatformUserDto } from "@japra/api-contract";
import { LogOut, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { fetchPlatformMe, logoutPlatformSession } from "@/lib/platform/platformApiClient";
import { PLATFORM_NAV_ITEMS } from "./platformNavConfig";

const PlatformOperatorContext = createContext<PlatformUserDto | null>(null);

export function usePlatformOperator(): PlatformUserDto | null {
  return useContext(PlatformOperatorContext);
}

export function PlatformShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [operator, setOperator] = useState<PlatformUserDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchPlatformMe().then((res) => {
      if (!active) return;
      if (!res.ok || !res.data?.platform_user) {
        router.replace("/admin/login");
        return;
      }
      setOperator(res.data.platform_user);
      setLoading(false);
    }).catch(() => {
      if (active) {
        setError("Unable to verify platform session.");
        setLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, [router]);

  async function handleLogout() {
    await logoutPlatformSession();
    router.replace("/admin/login");
  }

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-canvas text-sm text-muted">
        Verifying isolated platform session...
      </div>
    );
  }

  if (error || !operator) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-canvas text-sm text-ink">
        <p>{error ?? "Platform session required."}</p>
        <Link href="/admin/login" className="rounded-lg bg-ink px-4 py-2 text-xs text-canvas">
          Sign In
        </Link>
      </div>
    );
  }

  const visibleItems = PLATFORM_NAV_ITEMS.filter((item) =>
    item.allowedRoles.includes(operator.platform_role),
  );
  const groups = Array.from(new Set(visibleItems.map((i) => i.group)));

  return (
    <PlatformOperatorContext.Provider value={operator}>
      <div className="flex min-h-dvh bg-canvas text-ink">
        <aside className="flex w-64 shrink-0 flex-col border-r border-line bg-surface">
          <div className="flex items-center gap-2.5 border-b border-line px-4 py-4">
            <span className="inline-flex size-8 items-center justify-center rounded-lg bg-tint-lavender text-[var(--tint-ink-lavender)]">
              <ShieldCheck className="size-4" aria-hidden />
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">Japra Platform</p>
              <p className="truncate font-mono text-[10px] text-muted">admin.japra.com</p>
            </div>
          </div>

          <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4" aria-label="Platform Navigation">
            {groups.map((group) => (
              <div key={group} className="space-y-1">
                <p className="px-2 font-mono text-[10px] font-semibold tracking-wider text-muted">
                  {group}
                </p>
                {visibleItems
                  .filter((item) => item.group === group)
                  .map((item) => {
                    const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        className={`block rounded-lg px-2.5 py-2 text-xs font-medium transition ${
                          active
                            ? "bg-ink text-canvas"
                            : "text-ink/80 hover:bg-canvas hover:text-ink"
                        }`}
                      >
                        {item.label}
                      </Link>
                    );
                  })}
              </div>
            ))}
          </nav>

          <div className="border-t border-line p-3">
            <p className="truncate text-xs font-medium">{operator.full_name}</p>
            <p className="truncate font-mono text-[10px] text-muted">{operator.platform_role}</p>
            <button
              type="button"
              onClick={handleLogout}
              className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-xs font-medium hover:bg-canvas"
            >
              <LogOut className="size-3.5" aria-hidden />
              Sign Out
            </button>
          </div>
        </aside>

        <main className="min-w-0 flex-1 overflow-x-auto p-6">{children}</main>
      </div>
    </PlatformOperatorContext.Provider>
  );
}
