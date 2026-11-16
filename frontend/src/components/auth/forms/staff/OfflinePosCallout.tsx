"use client";

import { MonitorSmartphone } from "lucide-react";

export function OfflinePosCallout() {
  return (
    <div className="flex items-start gap-3 rounded-lg border border-line bg-surface p-3">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-tint-lavender text-[var(--tint-ink-lavender)]">
        <MonitorSmartphone className="size-4" aria-hidden />
      </span>
      <div className="min-w-0 text-[11.5px]">
        <p className="font-semibold text-ink">Offline POS Terminal? Use pos.japra.com</p>
        <p className="mt-0.5 leading-snug text-muted">
          Cashier shifts hand off via 60s ticket (up to 72h offline sync).
        </p>
      </div>
    </div>
  );
}

