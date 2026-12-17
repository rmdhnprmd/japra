"use client";

import { AlertTriangle, LayoutDashboard, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import * as Sentry from "@sentry/nextjs";

export default function ErpWorkspaceError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error, {
      tags: { boundary: "web-erp:workspace-error" },
      extra: { digest: error?.digest ?? null },
    });
    console.error("[JapraERP:WorkspaceBoundary]", {
      name: error?.name ?? "Error",
      digest: error?.digest ?? null,
    });
  }, [error]);

  return (
    <div className="mx-auto flex min-h-[60vh] max-w-xl items-center justify-center px-4 py-12">
      <section
        role="alert"
        aria-live="assertive"
        className="w-full rounded-2xl border border-line bg-surface p-7 shadow-sm"
      >
        <div className="mb-4 inline-flex size-10 items-center justify-center rounded-xl border border-amber-500/25 bg-amber-500/10 text-amber-400">
          <AlertTriangle className="size-5" aria-hidden />
        </div>
        <h2 className="text-base font-semibold text-ink">
          Modul ERP Mengalami Kendala Tampilan
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Komponen workspace gagal dirender. Anda dapat memulihkan tampilan modul ini atau kembali
          ke Dashboard tanpa kehilangan sesi login.
        </p>
        {error?.digest ? (
          <p className="mt-3 rounded-lg border border-line bg-bg px-3 py-1.5 font-mono text-xs text-muted">
            Ref ID: {error.digest}
          </p>
        ) : null}
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex min-h-9 items-center gap-2 rounded-xl bg-accent px-4 py-2 text-xs font-medium text-white transition hover:opacity-90"
          >
            <RefreshCw className="size-3.5" aria-hidden />
            <span>Pulihkan Modul</span>
          </button>
          <Link
            href="/dashboard"
            className="inline-flex min-h-9 items-center gap-2 rounded-xl border border-line bg-bg px-4 py-2 text-xs font-medium text-ink transition hover:bg-surface"
          >
            <LayoutDashboard className="size-3.5" aria-hidden />
            <span>Ke Dashboard</span>
          </Link>
        </div>
      </section>
    </div>
  );
}
