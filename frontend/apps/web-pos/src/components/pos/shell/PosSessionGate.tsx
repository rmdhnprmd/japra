"use client";

import { PosEmptyState } from "@/components/pos/ui";
import { usePosMessages } from "@/components/pos/usePosLocale";
import { usePosSession } from "@/lib/pos/PosSessionContext";
import { KeyRound, Loader2 } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

export function PosSessionGate({ children }: { children: ReactNode }) {
  const pos = usePosSession();
  const m = usePosMessages();

  if (!pos.ready) {
    return (
      <div className="flex min-h-[52vh] items-center justify-center">
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-line bg-surface px-8 py-7 text-center shadow-[var(--shadow-card)]">
          <Loader2 className="size-6 animate-spin text-accent" aria-hidden />
          <p className="text-sm font-medium text-ink">{m.pos.common.loading}</p>
          <p className="font-mono text-xs text-muted">Memuat katalog lokal &amp; sesi IndexedDB</p>
        </div>
      </div>
    );
  }

  if (!pos.bootstrap) {
    return (
      <div className="mx-auto max-w-md py-10">
        <PosEmptyState
          icon={<KeyRound className="size-5 text-accent" aria-hidden />}
          title="Terminal Belum Masuk"
          description="Masuk dengan Staff ID kasir atau Email Manajer Cabang untuk mengaktifkan terminal POS."
          action={
            <Link
              href="/login"
              prefetch={false}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-accent px-5 text-xs font-semibold text-accent-ink transition hover:bg-accent-hover active:scale-[0.98]"
            >
              Masuk Terminal POS
            </Link>
          }
        />
      </div>
    );
  }

  return <>{children}</>;
}
