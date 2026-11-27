"use client";

import { PosBadge } from "@/components/pos/ui";
import { KeyRound } from "lucide-react";

interface PosLoginHeaderProps {
  isOnline: boolean;
}

export function PosLoginHeader({ isOnline }: PosLoginHeaderProps) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="flex items-start gap-3">
        <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-accent-border bg-accent-soft text-accent">
          <KeyRound className="size-5" aria-hidden />
        </div>
        <div>
          <h1 className="font-display text-xl font-semibold tracking-tight text-ink">
            Masuk Terminal POS
          </h1>
          <p className="mt-1 text-sm leading-relaxed text-muted">
            Gunakan Staff ID kasir atau akun Manajer untuk membuka sesi cabang.
          </p>
        </div>
      </div>
      <PosBadge tone={isOnline ? "positive" : "danger"} className="hidden sm:inline-flex">
        {isOnline ? "DPoP" : "Offline"}
      </PosBadge>
    </div>
  );
}
