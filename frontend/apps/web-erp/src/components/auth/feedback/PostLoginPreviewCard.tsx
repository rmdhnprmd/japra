"use client";

import Link from "next/link";
import { ArrowRight, CheckCircle2, RotateCcw } from "lucide-react";
import type { PostLoginRoutingResult } from "@/lib/auth/types";

interface PostLoginPreviewCardProps {
  routing: PostLoginRoutingResult;
  onReset: () => void;
}

const primaryButtonClass =
  "inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-[var(--cta-bg)] px-4 text-[13px] font-semibold whitespace-nowrap text-[var(--cta-ink)] shadow-[var(--shadow-cta)] transition-colors hover:bg-[var(--cta-hover)]";

const secondaryButtonClass =
  "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg border border-line-strong bg-surface px-3.5 text-[13px] font-medium whitespace-nowrap text-ink transition-colors hover:bg-surface-2";

function resolvePosHandoffHref(destinationPath: string): string {
  const configured = process.env.NEXT_PUBLIC_POS_URL?.trim().replace(/\/+$/, "");
  if (configured) {
    return `${configured}${destinationPath}`;
  }
  if (typeof window !== "undefined") {
    const { protocol, hostname, port } = window.location;
    if (hostname === "localhost" || hostname === "127.0.0.1") {
      return `${protocol}//${hostname}:3001${destinationPath}`;
    }
    if (port === "3000") {
      return `${protocol}//${hostname}:3001${destinationPath}`;
    }
  }
  return `http://localhost:3001${destinationPath}`;
}

export function PostLoginPreviewCard({ routing, onReset }: PostLoginPreviewCardProps) {
  const isPosDestination = routing.destinationPath.startsWith("/pos");
  const hasWorkspaceDestination =
    routing.destinationPath.startsWith("/onboarding") ||
    routing.destinationPath.startsWith("/dashboard") ||
    routing.destinationPath.startsWith("/workspace");

  return (
    <div className="space-y-4 rounded-xl border border-line bg-surface p-5 shadow-[var(--shadow-glass)]">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-tint-mint px-2.5 py-0.5 text-[11px] font-semibold text-[var(--tint-ink-mint)]">
          <CheckCircle2 className="size-3.5" aria-hidden />
          Session Ready (Preview)
        </span>
        <span className="font-mono text-[10.5px] text-muted">{routing.sessionCookieName}</span>
      </div>

      <div>
        <h1 className="font-display text-[22px] font-semibold tracking-tight text-ink">
          Post-Login Routing Resolved
        </h1>
        <p className="mt-1 text-[13px] leading-relaxed text-muted">{routing.notes}</p>
      </div>

      <dl className="space-y-2 rounded-lg border border-line bg-bg/60 p-3.5 text-[12px]">
        <div className="flex items-start justify-between gap-3">
          <dt className="shrink-0 text-muted">Account</dt>
          <dd className="min-w-0 text-right font-mono font-medium break-all text-ink">
            {routing.identifier}
          </dd>
        </div>
        <div className="flex items-start justify-between gap-3">
          <dt className="shrink-0 text-muted">Role</dt>
          <dd className="min-w-0 text-right font-medium text-ink">{routing.roleLabel}</dd>
        </div>
        <div className="flex items-start justify-between gap-3">
          <dt className="shrink-0 text-muted">Scope</dt>
          <dd className="min-w-0 text-right text-ink">{routing.branchLabel}</dd>
        </div>
        {routing.handoffCode ? (
          <div className="flex items-start justify-between gap-3">
            <dt className="shrink-0 text-muted">Handoff</dt>
            <dd className="min-w-0 text-right font-mono text-[11px] break-all text-accent">
              {routing.handoffCode}
            </dd>
          </div>
        ) : null}
        <div className="flex items-start justify-between gap-3 border-t border-line pt-2">
          <dt className="shrink-0 text-muted">Target Route</dt>
          <dd className="flex min-w-0 items-start justify-end gap-1 text-right font-mono text-[11.5px] font-semibold text-accent">
            <span className="min-w-0 break-all">{routing.destinationLabel}</span>
            <ArrowRight className="mt-[3px] size-3 shrink-0" aria-hidden />
          </dd>
        </div>
      </dl>

      <div className="space-y-2.5">
        {isPosDestination ? (
          <>
            <a href={resolvePosHandoffHref(routing.destinationPath)} className={primaryButtonClass}>
              <span>Buka Terminal POS</span>
              <ArrowRight className="size-3.5 shrink-0" aria-hidden />
            </a>
            <div className="grid grid-cols-2 gap-2.5">
              <button type="button" onClick={onReset} className={secondaryButtonClass}>
                <RotateCcw className="size-3.5 shrink-0" aria-hidden />
                <span>Switch</span>
              </button>
              <Link href="/" className={secondaryButtonClass}>
                Back to Home
              </Link>
            </div>
          </>
        ) : hasWorkspaceDestination ? (
          <>
            <Link href={routing.destinationPath} className={primaryButtonClass}>
              <span>
                {routing.destinationPath.startsWith("/onboarding")
                  ? "Continue to Onboarding"
                  : "Open Workspace"}
              </span>
              <ArrowRight className="size-3.5 shrink-0" aria-hidden />
            </Link>
            <div className="grid grid-cols-2 gap-2.5">
              <button type="button" onClick={onReset} className={secondaryButtonClass}>
                <RotateCcw className="size-3.5 shrink-0" aria-hidden />
                <span>Switch</span>
              </button>
              <Link href="/" className={secondaryButtonClass}>
                Back to Home
              </Link>
            </div>
          </>
        ) : (
          <>
            <button type="button" onClick={onReset} className={primaryButtonClass}>
              <RotateCcw className="size-3.5 shrink-0" aria-hidden />
              <span>Switch Account / Flow</span>
            </button>
            <Link href="/" className={`${secondaryButtonClass} w-full`}>
              Back to Home
            </Link>
          </>
        )}
      </div>
    </div>
  );
}

