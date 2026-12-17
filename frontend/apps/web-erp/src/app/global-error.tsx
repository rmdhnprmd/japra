"use client";

import { useEffect } from "react";
import * as Sentry from "@sentry/nextjs";

export default function ErpGlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error, {
      tags: { boundary: "web-erp:global-error" },
      extra: { digest: error?.digest ?? null },
    });
    console.error("[JapraERP:GlobalErrorBoundary]", {
      name: error?.name ?? "Error",
      digest: error?.digest ?? null,
    });
  }, [error]);

  return (
    <html lang="id" className="dark">
      <body className="flex min-h-svh items-center justify-center bg-[#121314] px-4 py-12 text-[#f4f4f5] antialiased">
        <main
          role="alert"
          aria-live="assertive"
          className="w-full max-w-md rounded-2xl border border-[#27272a] bg-[#18181b] p-8 shadow-xl"
        >
          <p className="font-mono text-xs uppercase tracking-widest text-[#f59e0b]">
            JapraERP Recovery Mode
          </p>
          <h1 className="mt-2 text-lg font-semibold text-white">
            Aplikasi Memerlukan Muat Ulang
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#a1a1aa]">
            Terjadi gangguan sistem pada shell utama. Silakan pulihkan sesi tampilan di bawah ini.
          </p>
          {error?.digest ? (
            <p className="mt-3 rounded-lg border border-[#27272a] bg-[#121314] px-3 py-2 font-mono text-xs text-[#a1a1aa]">
              Ref: {error.digest}
            </p>
          ) : null}
          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => reset()}
              className="inline-flex min-h-10 items-center justify-center rounded-xl bg-[#f97316] px-4 py-2 text-sm font-medium text-white transition hover:opacity-90"
            >
              Pulihkan Aplikasi
            </button>
          </div>
        </main>
      </body>
    </html>
  );
}
