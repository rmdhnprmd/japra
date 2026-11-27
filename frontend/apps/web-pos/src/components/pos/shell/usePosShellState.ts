"use client";

import { usePosMessages } from "@/components/pos/usePosLocale";
import type { PosSessionContextValue } from "@/lib/pos/PosSessionContext";
import { useEffect, useMemo, useState } from "react";
import type { PosBannerItem } from "./PosSystemBannerBar";

const ERP_BASE_URL = (process.env.NEXT_PUBLIC_ERP_URL ?? "http://localhost:3000").replace(/\/+$/, "");

/** Computes cover-shift countdown, ERP back-navigation links, and prioritized shell banners. */
export function usePosShellState(pos: PosSessionContextValue) {
  const m = usePosMessages();
  const [nowMs, setNowMs] = useState(0);

  useEffect(() => {
    const bootTimer = window.setTimeout(() => setNowMs(Date.now()), 0);
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => {
      window.clearTimeout(bootTimer);
      window.clearInterval(id);
    };
  }, []);

  const coverCountdown = useMemo(() => {
    if (nowMs === 0 || !pos.activeShift?.is_cover_shift || !pos.activeShift.cover_shift_expires_at) {
      return null;
    }
    const diffMs = Date.parse(pos.activeShift.cover_shift_expires_at) - nowMs;
    if (diffMs <= 0) return { expired: true, label: "00:00" };
    const hrs = Math.floor(diffMs / 3_600_000);
    const mins = Math.floor((diffMs % 3_600_000) / 60_000);
    return {
      expired: false,
      label: `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}`,
    };
  }, [nowMs, pos.activeShift]);

  const isSandbox = Boolean(pos.bootstrap?.device.is_sandbox);
  const showBackToErp = !pos.bootstrap || !pos.bootstrap.actor.is_pure_cashier || isSandbox;
  const backHref = isSandbox ? `${ERP_BASE_URL}/pos` : `${ERP_BASE_URL}/dashboard`;
  const backLabel = isSandbox ? m.pos.nav.backToSandbox : m.pos.nav.backToErp;

  const banners = useMemo<PosBannerItem[]>(() => {
    const list: PosBannerItem[] = [];

    if (pos.guard.hardExportOnlyLock || pos.decommissionedNotice || pos.hardSuspendedNotice) {
      list.push({
        id: "hard-lock",
        tone: "danger",
        message: pos.decommissionedNotice
          ? "Perangkat dinonaktifkan Admin. Unduh cadangan .japra-pos-backup di halaman Antrean Sync."
          : pos.hardSuspendedNotice
            ? "Workspace ditangguhkan penuh. Unduh cadangan transaksi untuk diimpor Admin."
            : m.pos.banners.hardLockedOffline,
        ctaLabel: "Buka Antrean Sync",
        ctaHref: "/pos/sync-queue",
      });
    }

    if (coverCountdown?.expired) {
      list.push({
        id: "cover-expired",
        tone: "danger",
        message: m.pos.banners.coverShiftExpired,
        ctaLabel: "Tutup Register",
        ctaHref: "/pos/shift",
      });
    }

    if (pos.duplicateTabBlocked) {
      list.push({
        id: "dup-tab",
        tone: "warning",
        message: "Terminal POS aktif di tab lain. Tutup tab duplikat agar antrean IndexedDB tetap konsisten.",
      });
    }

    if (pos.guard.quotaNearExpiry || pos.guard.leaseExpired) {
      list.push({
        id: "lease-quota",
        tone: "warning",
        message: `${m.pos.banners.quota72hWarning} (${Math.round(pos.guard.hoursSinceLastSync)}j/${pos.guard.maxHours}j · ${pos.guard.shiftsUsed}/${pos.guard.maxShifts} shift)`,
        ctaLabel: "Sinkronkan",
        ctaHref: "/pos/sync-queue",
      });
    }

    if (pos.syncBannerError) {
      list.push({
        id: "sync-err",
        tone: "warning",
        message: `Sinkronisasi tertunda: ${pos.syncBannerError}`,
        ctaLabel: "Cek Antrean",
        ctaHref: "/pos/sync-queue",
      });
    }

    if (isSandbox) {
      list.push({
        id: "sandbox",
        tone: "positive",
        message: m.pos.banners.sandboxNotice,
      });
    }

    return list;
  }, [
    coverCountdown?.expired,
    isSandbox,
    m.pos.banners.coverShiftExpired,
    m.pos.banners.hardLockedOffline,
    m.pos.banners.quota72hWarning,
    m.pos.banners.sandboxNotice,
    pos.decommissionedNotice,
    pos.duplicateTabBlocked,
    pos.guard.hardExportOnlyLock,
    pos.guard.hoursSinceLastSync,
    pos.guard.leaseExpired,
    pos.guard.maxHours,
    pos.guard.maxShifts,
    pos.guard.quotaNearExpiry,
    pos.guard.shiftsUsed,
    pos.hardSuspendedNotice,
    pos.syncBannerError,
  ]);

  return {
    coverCountdown,
    showBackToErp,
    backHref,
    backLabel,
    banners,
  };
}
