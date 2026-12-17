"use client";

import { useEffect } from "react";
import * as Sentry from "@sentry/nextjs";

export default function PosGlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error, {
      tags: { boundary: "web-pos:global-error" },
      extra: { digest: error?.digest ?? null },
    });
    console.error("[JapraPOS:GlobalErrorBoundary]", {
      name: error?.name ?? "Error",
      digest: error?.digest ?? null,
    });
  }, [error]);

  return (
    <html lang="id" className="light">
      <body className="flex min-h-svh items-center justify-center bg-[#fdf5f2] px-4 py-12 text-[#1f1a17] antialiased">
        <main
          role="alert"
          aria-live="assertive"
          className="w-full max-w-md rounded-2xl border border-[#e7d8d0] bg-white p-8 shadow-lg"
        >
          <p className="font-mono text-xs uppercase tracking-widest text-[#c2410c]">
            JapraPOS Recovery Mode
          </p>
          <h1 className="mt-2 text-lg font-semibold text-[#1f1a17]">
            Terminal Kasir Memerlukan Muat Ulang
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#57534e]">
            Terjadi gangguan pada shell terminal POS. Data transaksi offline dan antrean sinkronisasi
            Anda tetap tersimpan aman di IndexedDB perangkat.
          </p>
          {error?.digest ? (
            <p className="mt-3 rounded-lg border border-[#e7d8d0] bg-[#faf5f2] px-3 py-2 font-mono text-xs text-[#57534e]">
              Ref: {error.digest}
            </p>
          ) : null}
          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => reset()}
              className="inline-flex min-h-10 items-center justify-center rounded-xl bg-[#ea580c] px-4 py-2 text-sm font-medium text-white transition hover:opacity-90"
            >
              Pulihkan Terminal POS
            </button>
          </div>
        </main>
      </body>
    </html>
  );
}
