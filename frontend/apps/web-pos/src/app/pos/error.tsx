"use client";

import { PosAlert, PosButton } from "@/components/pos/ui";
import { RefreshCw } from "lucide-react";
import { useEffect } from "react";
import * as Sentry from "@sentry/nextjs";

export default function PosSectionError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error, {
      tags: { boundary: "web-pos:section-error" },
      extra: { digest: error?.digest ?? null },
    });
  }, [error]);
  return (
    <div className="mx-auto max-w-lg px-4 py-12">
      <PosAlert
        tone="danger"
        title="Terjadi Gangguan Tampilan POS"
        action={
          <PosButton
            variant="secondary"
            size="sm"
            leftIcon={<RefreshCw className="size-3.5" aria-hidden />}
            onClick={() => reset()}
          >
            Pulihkan Tampilan
          </PosButton>
        }
      >
        {error?.message || "Komponen POS mengalami kendala sementara. Data transaksi lokal Anda tetap aman di IndexedDB."}
      </PosAlert>
    </div>
  );
}
