"use client";

import type { WorkspaceContextDto } from "@japra/api-contract";
import { AlertTriangle, Menu, RefreshCw, Shield, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { resolveTopSystemBanners } from "@/lib/workspace/ddnsNav";
import type { SelectedScope } from "./WorkspaceContextProvider";

interface ErpHeaderProps {
  context: WorkspaceContextDto;
  selectedScope: SelectedScope;
  onOpenMobileMenu: () => void;
  onRefresh: () => void;
}

export function ErpHeader({
  context,
  selectedScope,
  onOpenMobileMenu,
  onRefresh,
}: ErpHeaderProps) {
  const [showAllAlerts, setShowAllAlerts] = useState(false);
  const banners = resolveTopSystemBanners(context);
  const primaryBanner = banners[0] ?? null;
  const extraBanners = banners.slice(1);

  let scopeSummary = "All business units";
  let scopeTimezone = context.tenant?.default_timezone ?? "Asia/Jakarta";

  if (selectedScope !== "ALL") {
    for (const unit of context.organization.business_units) {
      const found = unit.branches.find((b) => b.id === selectedScope);
      if (found) {
        scopeSummary = `${unit.name} › ${found.name} (${found.code})`;
        scopeTimezone = found.timezone;
        break;
      }
    }
  }

  return (
    <div className="sticky top-0 z-30">
      {/* Max 1 Top System Banner + "+N more alerts" popover (PRD 02 §5.3) */}
      {primaryBanner ? (
        <div
          className={`relative border-b px-4 py-2 text-xs ${
            primaryBanner.tone === "danger"
              ? "border-danger-border bg-danger-soft text-danger-ink"
              : primaryBanner.tone === "warning"
                ? "border-warning/35 bg-tint-peach/90 text-[var(--tint-ink-peach)]"
                : "border-line bg-surface-2 text-ink"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertTriangle className="size-3.5 shrink-0" aria-hidden />
              <span>{primaryBanner.message}</span>
            </div>
            <div className="flex items-center gap-2">
              {primaryBanner.ctaLabel && primaryBanner.ctaHref ? (
                <Link
                  href={primaryBanner.ctaHref}
                  className="rounded-md bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-ink transition hover:bg-white/20"
                >
                  {primaryBanner.ctaLabel}
                </Link>
              ) : null}
              {extraBanners.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setShowAllAlerts((prev) => !prev)}
                  className="rounded-full border border-white/20 bg-black/25 px-2.5 py-0.5 font-mono text-[10.5px] font-semibold text-ink"
                >
                  +{extraBanners.length} more alert{extraBanners.length > 1 ? "s" : ""}
                </button>
              ) : null}
            </div>
          </div>

          {showAllAlerts && extraBanners.length > 0 ? (
            <div className="mt-2 space-y-1.5 border-t border-white/15 pt-2">
              {extraBanners.map((b, idx) => (
                <div key={idx} className="flex items-center justify-between gap-2 text-[11.5px] opacity-90">
                  <span>{b.message}</span>
                  {b.ctaLabel && b.ctaHref ? (
                    <Link href={b.ctaHref} className="underline">
                      {b.ctaLabel}
                    </Link>
                  ) : null}
                </div>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Header bar */}
      <header className="flex h-14 items-center justify-between gap-3 border-b border-line bg-bg/90 px-4 backdrop-blur-md lg:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            className="rounded-lg border border-line bg-surface p-2 text-muted hover:text-ink lg:hidden"
          >
            <Menu className="size-4" />
          </button>
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-ink">{scopeSummary}</p>
            <p className="font-mono text-[10.5px] text-muted">
              {scopeTimezone} · Tier: {context.tenant?.subscription_tier ?? "TRIAL"} · SoD:{" "}
              {context.tenant?.sod_profile ?? "STRICT"}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <span
            className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[10.5px] sm:inline-flex ${
              context.user.is_mfa_enabled
                ? "border-positive/35 bg-tint-mint text-[var(--tint-ink-mint)]"
                : "border-warning/35 bg-tint-peach text-[var(--tint-ink-peach)]"
            }`}
          >
            {context.user.is_mfa_enabled ? (
              <>
                <ShieldCheck className="size-3" aria-hidden />
                <span>2FA Active</span>
              </>
            ) : (
              <>
                <Shield className="size-3" aria-hidden />
                <span>2FA Off</span>
              </>
            )}
          </span>
          <button
            type="button"
            onClick={onRefresh}
            title="Refresh workspace context"
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-muted transition hover:border-line-strong hover:text-ink"
          >
            <RefreshCw className="size-3.5" aria-hidden />
            <span className="hidden sm:inline">Sync</span>
          </button>
        </div>
      </header>
    </div>
  );
}

