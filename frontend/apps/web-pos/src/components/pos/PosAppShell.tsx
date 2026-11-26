"use client";

import { usePosSession } from "@/lib/pos/PosSessionContext";
import { ClockCalibrationModal } from "./ClockCalibrationModal";
import { IdleLockOverlay } from "./IdleLockOverlay";
import { ThermalReceiptView } from "./ThermalReceiptView";
import { usePosMessages } from "./usePosLocale";
import {
  ArrowLeft,
  Clock,
  FileText,
  Lock,
  LogOut,
  Menu,
  Receipt,
  RefreshCw,
  ShoppingBag,
  Store,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

const ERP_BASE_URL = (process.env.NEXT_PUBLIC_ERP_URL ?? "http://localhost:3000").replace(/\/+$/, "");

export function PosAppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const m = usePosMessages();
  const pos = usePosSession();
  const [drawerOpen, setDrawerOpen] = useState(false);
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
    if (nowMs === 0 || !pos.activeShift?.is_cover_shift || !pos.activeShift.cover_shift_expires_at) return null;
    const diffMs = Date.parse(pos.activeShift.cover_shift_expires_at) - nowMs;
    if (diffMs <= 0) return { expired: true, label: "00:00" };
    const hrs = Math.floor(diffMs / 3_600_000);
    const mins = Math.floor((diffMs % 3_600_000) / 60_000);
    return { expired: false, label: `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}` };
  }, [nowMs, pos.activeShift]);

  const navItems = [
    { href: "/pos/register", label: m.pos.nav.register, icon: ShoppingBag },
    { href: "/pos/held-bills", label: `${m.pos.nav.heldBills} (${pos.heldBills.length})`, icon: FileText },
    { href: "/pos/orders", label: m.pos.nav.orders, icon: Receipt },
    { href: "/pos/shift", label: m.pos.nav.shift, icon: Store },
    { href: "/pos/sync-queue", label: `${m.pos.nav.syncQueue} (${pos.pendingOrders.length})`, icon: RefreshCw },
  ];

  const isSandbox = Boolean(pos.bootstrap?.device.is_sandbox);
  const backHref = isSandbox ? `${ERP_BASE_URL}/pos` : `${ERP_BASE_URL}/dashboard`;
  const backLabel = isSandbox ? m.pos.nav.backToSandbox : m.pos.nav.backToErp;

  return (
    <div className="min-h-screen bg-[var(--pos-bg)] text-[var(--pos-ink)]">
      {/* 64px High-Contrast TopBar */}
      <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-[var(--pos-border)] bg-[var(--pos-surface)] px-3 sm:px-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Buka Menu POS"
            className="flex size-11 items-center justify-center rounded-xl border border-[var(--pos-border-strong)] bg-[var(--pos-surface-2)] text-[var(--pos-ink)] hover:border-[var(--pos-accent)]"
          >
            <Menu className="size-5" aria-hidden />
          </button>

          <div className="hidden sm:block">
            <p className="text-sm font-semibold leading-tight text-[var(--pos-ink)]">
              {pos.bootstrap?.branch.name ?? "JapraERP POS"}
            </p>
            <p className="font-mono text-[11px] text-[var(--pos-muted)]">
              {pos.bootstrap?.device.device_name ?? "Belum Terpairing"} ·{" "}
              {pos.activeShift ? `${pos.activeShift.shift_number} (${pos.activeShift.cashier_name ?? "Kasir"})` : "Shift Tutup"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {coverCountdown ? (
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-mono text-xs font-semibold ${
                coverCountdown.expired
                  ? "border border-red-500/50 bg-red-500/20 text-red-200"
                  : "border border-amber-500/50 bg-amber-500/20 text-amber-200"
              }`}
            >
              <Clock className="size-3.5" aria-hidden />
              <span>COVER {coverCountdown.label}</span>
            </span>
          ) : null}

          <Link
            href="/pos/sync-queue"
            className={`inline-flex h-10 items-center gap-2 rounded-full border px-3 font-mono text-xs font-medium ${
              pos.syncState === "online_synced"
                ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                : pos.syncState === "syncing"
                  ? "border-amber-500/40 bg-amber-500/15 text-amber-200"
                  : "border-red-500/40 bg-red-500/15 text-red-200"
            }`}
          >
            {pos.syncState === "online_synced" ? (
              <Wifi className="size-3.5" aria-hidden />
            ) : pos.syncState === "syncing" ? (
              <RefreshCw className="size-3.5 animate-spin" aria-hidden />
            ) : (
              <WifiOff className="size-3.5" aria-hidden />
            )}
            <span>
              {pos.syncState === "online_synced"
                ? m.pos.statusPill.onlineSynced
                : pos.syncState === "syncing"
                  ? `${m.pos.statusPill.syncing} (${pos.pendingOrders.length})`
                  : `${m.pos.statusPill.offlineMode} (${pos.pendingOrders.length})`}
            </span>
          </Link>

          <a
            href={backHref}
            className="hidden h-10 items-center gap-1.5 rounded-xl border border-[var(--pos-border-strong)] px-3 text-xs font-medium text-[var(--pos-muted)] hover:text-[var(--pos-ink)] md:inline-flex"
          >
            <ArrowLeft className="size-3.5" aria-hidden />
            <span>{backLabel}</span>
          </a>
        </div>
      </header>

      {/* Banners Strip */}
      <div className="no-print space-y-1 px-3 pt-2 sm:px-5">
        {isSandbox ? (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 font-mono text-xs text-emerald-300">
            {m.pos.banners.sandboxNotice}
          </div>
        ) : null}
        {pos.duplicateTabBlocked ? (
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/15 px-3 py-2 text-xs text-amber-200">
            Terminal POS sudah aktif di tab lain. Tutup salah satu tab untuk mencegah konflik antrean IndexedDB.
          </div>
        ) : null}
        {coverCountdown?.expired ? (
          <div className="rounded-xl border border-red-500/50 bg-red-500/20 px-3 py-2 text-xs font-semibold text-red-200">
            {m.pos.banners.coverShiftExpired}
          </div>
        ) : null}
        {pos.guard.quotaNearExpiry || pos.guard.leaseExpired ? (
          <div className="rounded-xl border border-amber-500/50 bg-amber-500/15 px-3 py-2 text-xs text-amber-200">
            {m.pos.banners.quota72hWarning} ({Math.round(pos.guard.hoursSinceLastSync)}j / {pos.guard.maxHours}j ·{" "}
            {pos.guard.shiftsUsed}/{pos.guard.maxShifts} shift)
          </div>
        ) : null}
        {pos.guard.hardExportOnlyLock || pos.decommissionedNotice || pos.hardSuspendedNotice ? (
          <div className="rounded-xl border border-red-500/50 bg-red-500/20 px-3 py-2 text-xs font-semibold text-red-200">
            {pos.decommissionedNotice
              ? "Perangkat dinonaktifkan paksa oleh Tenant Admin. Ekspor cadangan .japra-pos-backup di Antrean Sync."
              : pos.hardSuspendedNotice
                ? "Workspace Hard Suspended oleh Penagihan. Ekspor cadangan transaksi untuk impor oleh Admin."
                : m.pos.banners.hardLockedOffline}
          </div>
        ) : null}
        {pos.syncBannerError ? (
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
            Sync: {pos.syncBannerError}
          </div>
        ) : null}
      </div>

      {/* Main Content */}
      <main className="no-print mx-auto max-w-[1600px] p-3 sm:p-5">{children}</main>

      {/* Slide-Over 320px Navigation Drawer */}
      {drawerOpen ? (
        <div className="no-print fixed inset-0 z-40 flex bg-black/70">
          <aside className="flex h-full w-80 flex-col border-r border-[var(--pos-border)] bg-[var(--pos-surface)] p-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--pos-border)] pb-3">
              <div>
                <p className="text-sm font-semibold text-[var(--pos-ink)]">{pos.bootstrap?.tenant.display_name ?? "JapraPOS"}</p>
                <p className="font-mono text-[11px] text-[var(--pos-muted)]">{pos.bootstrap?.actor.full_name ?? "Kasir"}</p>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="flex size-11 items-center justify-center rounded-xl text-[var(--pos-muted)] hover:bg-[var(--pos-surface-2)] hover:text-[var(--pos-ink)]"
                aria-label="Tutup Menu"
              >
                <X className="size-5" aria-hidden />
              </button>
            </div>

            <nav className="mt-4 flex-1 space-y-1.5">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setDrawerOpen(false)}
                    className={`flex h-12 items-center gap-3 rounded-xl px-3.5 text-sm font-medium transition ${
                      active
                        ? "bg-[var(--pos-accent)] text-[var(--pos-accent-ink)] font-semibold"
                        : "text-[var(--pos-ink)] hover:bg-[var(--pos-surface-2)]"
                    }`}
                  >
                    <Icon className="size-4 shrink-0" aria-hidden />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>

            <div className="space-y-2 border-t border-[var(--pos-border)] pt-3">
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  pos.lockTerminal();
                }}
                className="flex h-11 w-full items-center gap-3 rounded-xl border border-[var(--pos-border-strong)] px-3.5 text-xs font-medium text-[var(--pos-ink)] hover:border-[var(--pos-accent)]"
              >
                <Lock className="size-4" aria-hidden />
                <span>{m.pos.nav.lockTerminal}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  void pos.switchCashier();
                }}
                className="flex h-11 w-full items-center gap-3 rounded-xl border border-red-500/30 px-3.5 text-xs font-medium text-red-300 hover:bg-red-500/10"
              >
                <LogOut className="size-4" aria-hidden />
                <span>{m.pos.nav.switchCashier}</span>
              </button>
              <a
                href={backHref}
                className="flex h-11 w-full items-center gap-3 rounded-xl px-3.5 text-xs text-[var(--pos-muted)] hover:text-[var(--pos-ink)]"
              >
                <ArrowLeft className="size-4" aria-hidden />
                <span>{backLabel}</span>
              </a>
            </div>
          </aside>
          <div className="flex-1" onClick={() => setDrawerOpen(false)} />
        </div>
      ) : null}

      {/* Security Overlays */}
      {pos.leaseState.clock_tampered ? (
        <ClockCalibrationModal onCalibrate={pos.calibrateClock} />
      ) : pos.isIdleLocked && pos.bootstrap ? (
        <IdleLockOverlay
          cashierName={pos.bootstrap.actor.full_name}
          hasLocalVerifier={pos.actorHasPinVerifier}
          onUnlock={pos.unlockTerminal}
          onSwitchCashier={pos.switchCashier}
        />
      ) : null}

      {/* Hidden Thermal Receipt Print Sheet */}
      {pos.bootstrap && pos.lastPrintedReceipt ? (
        <ThermalReceiptView
          storeName={pos.bootstrap.tenant.display_name}
          branchName={pos.bootstrap.branch.name}
          order={pos.lastPrintedReceipt.order}
          cashTendered={pos.lastPrintedReceipt.cashTendered}
          changeAmount={pos.lastPrintedReceipt.changeAmount}
        />
      ) : null}
    </div>
  );
}
