"use client";

import { usePosMessages } from "@/components/pos/usePosLocale";
import type { PosSessionContextValue } from "@/lib/pos/PosSessionContext";
import { cn } from "@japra/ui";
import { RefreshCw, Wifi, WifiOff } from "lucide-react";
import Link from "next/link";

interface PosSyncStatusPillProps {
  ready: boolean;
  syncState: PosSessionContextValue["syncState"];
  pendingCount: number;
}

type SyncStatus = "loading" | "synced" | "syncing" | "offline";

const STATUS_TONE: Record<SyncStatus, string> = {
  loading: "border-line bg-surface-2/75 text-muted",
  synced: "border-[var(--positive-border)] bg-tint-mint text-[var(--tint-ink-mint)]",
  syncing: "border-[var(--warning-border)] bg-tint-peach text-[var(--tint-ink-peach)]",
  offline: "border-danger-border bg-danger-soft text-danger-ink",
};

function resolveStatus(ready: boolean, syncState: PosSyncStatusPillProps["syncState"]): SyncStatus {
  if (!ready) return "loading";
  if (syncState === "online_synced") return "synced";
  if (syncState === "syncing") return "syncing";
  return "offline";
}

function StatusIcon({ status }: { status: SyncStatus }) {
  if (status === "synced") return <Wifi className="size-3 shrink-0" aria-hidden />;
  if (status === "offline") return <WifiOff className="size-3 shrink-0" aria-hidden />;
  return <RefreshCw className="size-3 shrink-0 animate-spin" aria-hidden />;
}

export function PosSyncStatusPill({ ready, syncState, pendingCount }: PosSyncStatusPillProps) {
  const m = usePosMessages();
  const status = resolveStatus(ready, syncState);

  const fullLabel: Record<SyncStatus, string> = {
    loading: "Memuat Sesi...",
    synced: m.pos.statusPill.onlineSynced,
    syncing: `${m.pos.statusPill.syncing} (${pendingCount})`,
    offline: `${m.pos.statusPill.offlineMode} (${pendingCount})`,
  };
  const shortLabel = status === "loading" ? "..." : status === "synced" ? "Online" : `${pendingCount}`;

  return (
    <Link
      href="/pos/sync-queue"
      prefetch={false}
      aria-label={fullLabel[status]}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[11px] font-semibold transition-[opacity,transform] hover:opacity-90 active:scale-[0.98]",
        STATUS_TONE[status],
      )}
    >
      <StatusIcon status={status} />
      <span className="hidden md:inline">{fullLabel[status]}</span>
      <span className="md:hidden" aria-hidden>
        {shortLabel}
      </span>
    </Link>
  );
}
