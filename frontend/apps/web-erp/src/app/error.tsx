"use client";

import { AlertTriangle, Home, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import * as Sentry from "@sentry/nextjs";

export default function ErpRootError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error, {
      tags: { boundary: "web-erp:root-error" },
      extra: { digest: error?.digest ?? null },
    });
    console.error("[JapraERP:ErrorBoundary]", {
      name: error?.name ?? "Error",
      digest: error?.digest ?? null,
    });
  }, [error]);

  return (
    <main className="flex min-h-svh items-center justify-center bg-bg px-4 py-12 text-ink">
      <section
        role="alert"
        aria-live="assertive"
        className="w-full max-w-lg rounded-2xl border border-line bg-surface p-8 shadow-sm"
      >
        <div className="mb-4 inline-flex size-11 items-center justify-center rounded-xl border border-red-500/25 bg-red-500/10 text-red-400">
          <AlertTriangle className="size-5" aria-hidden />
        </div>
        <h1 className="text-lg font-semibold tracking-tight text-ink">
          Terjadi Gangguan Sementara / Unexpected Application Error
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Halaman mengalami kendala tak terduga saat memuat tampilan. Data transaksi Anda tetap aman
          dan tidak ada mutasi parsial yang disimpan.
        </p>
        {error?.digest ? (
          <p className="mt-3 rounded-lg border border-line bg-bg px-3 py-2 font-mono text-xs text-muted">
            Kode Referensi: {error.digest}
          </p>
        ) : null}
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-accent px-4 py-2 text-sm font-medium text-white transition hover:opacity-90"
          >
            <RefreshCw className="size-4" aria-hidden />
            <span>Muat Ulang / Try Again</span>
          </button>
          <Link
            href="/"
            className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-line bg-bg px-4 py-2 text-sm font-medium text-ink transition hover:bg-surface"
          >
            <Home className="size-4" aria-hidden />
            <span>Kembali ke Beranda</span>
          </Link>
        </div>
      </section>
    </main>
  );
}
