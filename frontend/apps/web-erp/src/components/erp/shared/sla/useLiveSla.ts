"use client";

import type { DocumentSlaDto } from "@japra/api-contract";
import { useEffect, useMemo, useState } from "react";
import { computeLiveSlaSnapshot, type LiveSlaSnapshot } from "./slaUtils";

/**
 * Lightweight live SLA countdown hook.
 * Ticks every 60s (or 15s when < 5m remain) ONLY for active, unpaused SLAs.
 */
export function useLiveSla(sla: DocumentSlaDto | null | undefined): LiveSlaSnapshot | null {
  const [clientNowMs, setClientNowMs] = useState<number | null>(null);

  const shouldTick = Boolean(
    sla && sla.is_active && sla.sla_state !== "paused" && !sla.sla_paused_at && sla.sla_due_at,
  );

  const effectiveNowMs = clientNowMs ?? Number.NaN;

  const dueMs = sla?.sla_due_at ? Date.parse(sla.sla_due_at) : Number.NaN;
  const nearDeadline =
    Number.isFinite(dueMs) &&
    Number.isFinite(effectiveNowMs) &&
    Math.abs(dueMs - effectiveNowMs) < 5 * 60 * 1000;

  useEffect(() => {
    if (!shouldTick) return undefined;
    const syncTimer = window.setTimeout(() => {
      setClientNowMs(Date.now());
    }, 0);
    const intervalMs = nearDeadline ? 15_000 : 60_000;
    const timer = window.setInterval(() => {
      setClientNowMs(Date.now());
    }, intervalMs);
    return () => {
      window.clearTimeout(syncTimer);
      window.clearInterval(timer);
    };
  }, [shouldTick, nearDeadline]);

  return useMemo(() => {
    if (!sla) return null;
    return computeLiveSlaSnapshot(sla, effectiveNowMs);
  }, [sla, effectiveNowMs]);
}
