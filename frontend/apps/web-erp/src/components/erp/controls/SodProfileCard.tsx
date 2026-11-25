"use client";

import type { ControlsOverviewDto } from "@japra/api-contract";
import { Lock, ShieldCheck } from "lucide-react";
import { useState, useTransition } from "react";
import { toggleSingleOwnerOverride, updateSodProfile } from "@/lib/workspace/workspaceClient";

interface SodProfileCardProps {
  tenant: ControlsOverviewDto["tenant"];
  capabilities: ControlsOverviewDto["capabilities"];
  onBeforeAction: () => void;
  onError: (data: unknown, fallback: string) => void;
  onSuccess: (message: string, refreshWorkspace?: boolean) => Promise<void> | void;
}

export function SodProfileCard({
  tenant,
  capabilities,
  onBeforeAction,
  onError,
  onSuccess,
}: SodProfileCardProps) {
  const [isPending, startTransition] = useTransition();
  const [downgradePin, setDowngradePin] = useState("");
  const [downgradeReason, setDowngradeReason] = useState("");

  function handleSodProfileChange(target: "STRICT" | "LIGHT") {
    onBeforeAction();
    startTransition(async () => {
      const res = await updateSodProfile({
        target_profile: target,
        online_pin: target === "LIGHT" ? downgradePin.trim() : undefined,
        reason: target === "LIGHT" ? downgradeReason.trim() : undefined,
      });
      if (!res.ok) {
        onError(res.data, "Gagal mengubah profil SoD.");
        return;
      }
      setDowngradePin("");
      setDowngradeReason("");
      await onSuccess(`Profil SoD berhasil diubah ke ${target} dan dicatat permanen di Activity Log.`, true);
    });
  }

  function handleToggleSingleOwnerOverride(enabled: boolean) {
    onBeforeAction();
    startTransition(async () => {
      const res = await toggleSingleOwnerOverride(enabled);
      if (!res.ok) {
        onError(res.data, "Gagal mengubah pengaturan Single-Owner Override.");
        return;
      }
      await onSuccess(
        enabled
          ? "Single-Owner Override diaktifkan (wajib PIN Online TA & alasan tertulis di setiap persetujuan mandiri)."
          : "Single-Owner Override dinonaktifkan.",
        false,
      );
    });
  }

  return (
    <section className="space-y-4 rounded-2xl border border-line bg-surface p-5">
      <div>
        <h2 className="flex items-center gap-2 font-display text-base font-semibold text-ink">
          <ShieldCheck className="size-4 text-accent" aria-hidden />
          <span>Profil SoD &amp; Single-Owner Override</span>
        </h2>
        <p className="mt-1 text-xs text-muted">
          PT terkunci permanen pada profil <strong>STRICT</strong>. CV dapat menurunkan ke{" "}
          <strong>LIGHT</strong> dengan 2FA + PIN Online + Auditor Email terverifikasi + alasan tertulis.
        </p>
      </div>

      {tenant.entity_type === "PT" ? (
        <div className="flex items-start gap-2 rounded-xl border border-line bg-surface-2 p-3 text-xs text-muted">
          <Lock className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
          <span>
            Badan hukum <strong>PT</strong> terkunci permanen pada profil <strong>STRICT</strong> sesuai
            kebijakan tata kelola anti-fraud JapraERP.
          </span>
        </div>
      ) : null}

      {capabilities.can_upgrade_sod_profile ? (
        <div className="rounded-xl border border-line bg-surface-2 p-3.5 text-xs">
          <p className="font-semibold text-ink">Tingkatkan ke Profil STRICT</p>
          <p className="mt-1 text-muted">
            Memblokir perangkapan Manajer+Kasir dan menonaktifkan Single-Owner Override secara instan.
          </p>
          <button
            type="button"
            disabled={isPending}
            onClick={() => handleSodProfileChange("STRICT")}
            className="mt-2.5 inline-flex min-h-9 items-center rounded-lg bg-accent px-3 text-xs font-semibold text-accent-ink hover:opacity-90"
          >
            Aktifkan Profil STRICT
          </button>
        </div>
      ) : null}

      {capabilities.can_downgrade_sod_profile ? (
        <div className="space-y-2.5 rounded-xl border border-warning/35 bg-tint-peach/40 p-3.5 text-xs">
          <p className="font-semibold text-ink">Penurunan Profil CV: STRICT → LIGHT</p>
          <p className="text-[11.5px] text-muted">
            Wajib 2FA aktif, di luar masa tenang PIN 24 jam, Auditor Email terverifikasi, PIN Online TA, dan
            alasan tertulis permanen (minimal 15 karakter).
          </p>
          <input
            type="password"
            inputMode="numeric"
            value={downgradePin}
            onChange={(e) => setDowngradePin(e.target.value)}
            placeholder="PIN Online TA (6-8 digit)"
            className="w-full rounded-lg border border-line bg-surface px-3 py-2 font-mono text-xs text-ink"
          />
          <textarea
            rows={2}
            value={downgradeReason}
            onChange={(e) => setDowngradeReason(e.target.value)}
            placeholder="Tuliskan alasan operasional penurunan profil SoD CV (min. 15 karakter)..."
            className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-xs text-ink"
          />
          <button
            type="button"
            disabled={isPending}
            onClick={() => handleSodProfileChange("LIGHT")}
            className="inline-flex min-h-9 items-center rounded-lg border border-warning/40 bg-surface px-3 text-xs font-semibold text-ink hover:bg-surface-2"
          >
            Turunkan ke Profil LIGHT
          </button>
        </div>
      ) : null}

      {tenant.sod_profile === "LIGHT" ? (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface-2 p-3.5 text-xs">
          <div>
            <p className="font-semibold text-ink">Single-Owner Override (Profil LIGHT)</p>
            <p className="mt-0.5 text-[11.5px] text-muted">
              Izinkan pemilik menyetujui transaksi buatannya sendiri hingga Hard Cap dengan PIN TA &amp; alert
              Auditor Email.
            </p>
          </div>
          <button
            type="button"
            disabled={isPending}
            onClick={() => handleToggleSingleOwnerOverride(!tenant.single_owner_override_enabled)}
            className={`min-h-9 shrink-0 rounded-lg px-3 text-xs font-semibold transition ${
              tenant.single_owner_override_enabled
                ? "border border-positive/40 bg-tint-mint text-[var(--tint-ink-mint)]"
                : "border border-line bg-surface text-ink hover:bg-surface-3"
            }`}
          >
            {tenant.single_owner_override_enabled ? "Aktif (Matikan)" : "Aktifkan"}
          </button>
        </div>
      ) : null}
    </section>
  );
}
