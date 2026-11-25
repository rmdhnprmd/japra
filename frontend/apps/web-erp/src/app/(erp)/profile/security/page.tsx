"use client";

import type { MfaSetupPayloadDto, StructuredBlockPayload } from "@japra/api-contract";
import { AlertTriangle, CheckCircle2, KeyRound, Lock, ShieldCheck, Smartphone } from "lucide-react";
import { useState, useTransition } from "react";
import { StructuredBlockBanner } from "@/components/erp/StructuredBlockBanner";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import {
  enableProfileMfa,
  extractApiErrorMessage,
  isStructuredBlockPayload,
  setupProfileMfa,
  updateProfileOnlinePin,
  updateProfilePassword,
  updateProfilePosPin,
} from "@/lib/workspace/workspaceClient";

export default function ProfileSecurityPage() {
  const { context, refreshContext } = useWorkspaceContext();
  const [isPending, startTransition] = useTransition();
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [blockPayload, setBlockPayload] = useState<StructuredBlockPayload | null>(null);

  // Password form
  const [curPassword, setCurPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");

  // POS PIN form
  const [posPinPassword, setPosPinPassword] = useState("");
  const [newPosPin, setNewPosPin] = useState("");

  // Online PIN form (TA / Co-Admin)
  const [pinMode, setPinMode] = useState<"change" | "reset">("change");
  const [currentOnlinePin, setCurrentOnlinePin] = useState("");
  const [onlinePinPassword, setOnlinePinPassword] = useState("");
  const [newOnlinePin, setNewOnlinePin] = useState("");

  // MFA Setup
  const [mfaSetup, setMfaSetup] = useState<MfaSetupPayloadDto | null>(null);
  const [mfaCode, setMfaCode] = useState("");

  if (!context) return null;
  const { user, tenant } = context;

  function resetFeedback() {
    setNotice(null);
    setErrorMessage(null);
    setBlockPayload(null);
  }

  function handlePasswordSubmit(e: React.FormEvent) {
    e.preventDefault();
    resetFeedback();
    startTransition(async () => {
      const res = await updateProfilePassword({
        current_password: curPassword,
        new_password: newPassword,
      });
      if (!res.ok) {
        if (isStructuredBlockPayload(res.data)) setBlockPayload(res.data);
        else setErrorMessage(extractApiErrorMessage(res.data, "Gagal mengubah kata sandi."));
        return;
      }
      setCurPassword("");
      setNewPassword("");
      setNotice("Kata sandi akun berhasil diperbarui.");
      await refreshContext();
    });
  }

  function handlePosPinSubmit(e: React.FormEvent) {
    e.preventDefault();
    resetFeedback();
    startTransition(async () => {
      const res = await updateProfilePosPin({
        current_password: posPinPassword,
        new_pos_pin: newPosPin,
      });
      if (!res.ok) {
        if (isStructuredBlockPayload(res.data)) setBlockPayload(res.data);
        else setErrorMessage(extractApiErrorMessage(res.data, "Gagal merotasi PIN POS."));
        return;
      }
      setPosPinPassword("");
      setNewPosPin("");
      setNotice("PIN POS 6-digit berhasil dirotasi (pin_verifiers_version dinaikkan).");
      await refreshContext();
    });
  }

  function handleOnlinePinSubmit(e: React.FormEvent) {
    e.preventDefault();
    resetFeedback();
    startTransition(async () => {
      const res = await updateProfileOnlinePin({
        mode: pinMode,
        current_pin: pinMode === "change" ? currentOnlinePin : undefined,
        current_password: pinMode === "reset" ? onlinePinPassword : undefined,
        new_online_pin: newOnlinePin,
      });
      if (!res.ok) {
        if (isStructuredBlockPayload(res.data)) setBlockPayload(res.data);
        else setErrorMessage(extractApiErrorMessage(res.data, "Gagal memperbarui PIN Online TA."));
        return;
      }
      setCurrentOnlinePin("");
      setOnlinePinPassword("");
      setNewOnlinePin("");
      setNotice(
        pinMode === "reset"
          ? "PIN Online TA direset. Masa tenang 24 jam (24-Hour High-Risk Cooling Period) telah aktif."
          : "PIN Online Tenant Admin berhasil diubah.",
      );
      await refreshContext();
    });
  }

  function handleStartMfa() {
    resetFeedback();
    startTransition(async () => {
      const res = await setupProfileMfa();
      if (!res.ok) {
        setErrorMessage(extractApiErrorMessage(res.data, "Gagal memulai setup 2FA."));
        return;
      }
      setMfaSetup(res.data);
    });
  }

  function handleEnableMfa(e: React.FormEvent) {
    e.preventDefault();
    resetFeedback();
    startTransition(async () => {
      const res = await enableProfileMfa(mfaCode);
      if (!res.ok) {
        setErrorMessage(extractApiErrorMessage(res.data, "Kode TOTP 6-digit tidak valid."));
        return;
      }
      setMfaSetup(null);
      setMfaCode("");
      setNotice("2FA / MFA TOTP berhasil diaktifkan untuk akun Anda.");
      await refreshContext();
    });
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="font-mono text-[11px] uppercase tracking-wider text-accent">Profile &gt; Security</p>
        <h1 className="mt-1 font-display text-2xl font-semibold text-ink">Keamanan Kredensial &amp; 2FA</h1>
        <p className="mt-1 text-xs text-muted">
          Tersedia untuk seluruh pengguna web ERP (terpisah dari menu System eksklusif Tenant Admin — PRD 02 §5.2).
        </p>
      </div>

      {blockPayload ? <StructuredBlockBanner payload={blockPayload} onDismiss={() => setBlockPayload(null)} /> : null}
      {errorMessage ? (
        <div role="alert" className="rounded-xl border border-danger-border bg-danger-soft px-4 py-3 text-xs text-danger-ink">
          {errorMessage}
        </div>
      ) : null}
      {notice ? (
        <div className="flex items-center gap-2 rounded-xl border border-positive/35 bg-tint-mint px-4 py-3 text-xs text-[var(--tint-ink-mint)]">
          <CheckCircle2 className="size-4 shrink-0" aria-hidden />
          <span>{notice}</span>
        </div>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-2">
        {/* 1. Change Password */}
        <form onSubmit={handlePasswordSubmit} className="space-y-3 rounded-2xl border border-line bg-surface p-5">
          <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-ink">
            <Lock className="size-4 text-accent" aria-hidden />
            <span>Ubah Kata Sandi</span>
          </h2>
          <p className="text-xs text-muted">
            {user.is_tenant_admin
              ? "Admin/Co-Admin wajib minimal 10 karakter (huruf besar, huruf kecil, angka, dan simbol)."
              : "Staf cabang wajib minimal 8 karakter alfanumerik (huruf dan angka)."}
          </p>
          <div>
            <label className="mb-1 block text-[11px] text-muted">Kata Sandi Saat Ini</label>
            <input
              type="password"
              required
              value={curPassword}
              onChange={(e) => setCurPassword(e.target.value)}
              className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] text-muted">Kata Sandi Baru</label>
            <input
              type="password"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
            />
          </div>
          <button
            type="submit"
            disabled={isPending}
            className="inline-flex min-h-9 items-center rounded-lg bg-[var(--cta-bg)] px-4 text-xs font-semibold text-[var(--cta-ink)] disabled:opacity-50"
          >
            Simpan Kata Sandi
          </button>
        </form>

        {/* 2. 2FA / MFA TOTP */}
        <section className="space-y-3 rounded-2xl border border-line bg-surface p-5">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-ink">
              <ShieldCheck className="size-4 text-positive" aria-hidden />
              <span>Two-Factor Authentication (2FA TOTP)</span>
            </h2>
            <span
              className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold ${
                user.is_mfa_enabled
                  ? "bg-tint-mint text-[var(--tint-ink-mint)]"
                  : "bg-tint-peach text-[var(--tint-ink-peach)]"
              }`}
            >
              {user.is_mfa_enabled ? "AKTIF" : "NONAKTIF"}
            </span>
          </div>
          <p className="text-xs text-muted">
            Wajib aktif untuk 7 aksi sensitif Tenant Admin (aktivasi paket berbayar, perubahan Hard Cap, Reopen Period,
            Force Decommission, rotasi Auditor Email).
          </p>

          {!mfaSetup ? (
            <button
              type="button"
              disabled={isPending}
              onClick={handleStartMfa}
              className="inline-flex min-h-9 items-center rounded-lg border border-line-strong bg-bg px-4 text-xs font-semibold text-ink hover:border-accent"
            >
              {user.is_mfa_enabled ? "Regenerasi Secret 2FA" : "Mulai Aktivasi 2FA"}
            </button>
          ) : (
            <form onSubmit={handleEnableMfa} className="space-y-3 rounded-xl border border-line bg-bg/70 p-3.5 text-xs">
              <div>
                <p className="text-[11px] text-muted">Secret Key (Authenticator App):</p>
                <p className="mt-0.5 break-all font-mono text-xs font-semibold text-accent">{mfaSetup.secret}</p>
              </div>
              <div>
                <p className="text-[11px] text-muted">10 Kode Pemulihan (simpan di tempat aman):</p>
                <div className="mt-1 grid grid-cols-2 gap-1 font-mono text-[10.5px] text-ink">
                  {mfaSetup.recovery_codes.map((c) => (
                    <span key={c} className="rounded bg-surface px-2 py-0.5">
                      {c}
                    </span>
                  ))}
                </div>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  maxLength={6}
                  inputMode="numeric"
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, ""))}
                  placeholder="Kode 6-digit"
                  className="w-36 rounded-lg border border-line-strong bg-surface px-3 py-2 font-mono text-xs text-ink"
                />
                <button
                  type="submit"
                  disabled={isPending || mfaCode.length !== 6}
                  className="inline-flex min-h-9 items-center rounded-lg bg-[var(--cta-bg)] px-4 text-xs font-semibold text-[var(--cta-ink)] disabled:opacity-50"
                >
                  Verifikasi &amp; Aktifkan
                </button>
              </div>
            </form>
          )}
        </section>

        {/* 3. POS PIN Rotation */}
        <form onSubmit={handlePosPinSubmit} className="space-y-3 rounded-2xl border border-line bg-surface p-5">
          <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-ink">
            <Smartphone className="size-4 text-accent" aria-hidden />
            <span>Rotasi PIN POS 6-Digit</span>
          </h2>
          <p className="text-xs text-muted">
            Digunakan untuk pairing perangkat kasir, otorisasi void/diskon offline Manajer Cabang, dan laci kasir.
            Setiap rotasi menaikkan `pin_verifiers_version`.
          </p>
          <div>
            <label className="mb-1 block text-[11px] text-muted">Konfirmasi Kata Sandi Akun</label>
            <input
              type="password"
              required
              value={posPinPassword}
              onChange={(e) => setPosPinPassword(e.target.value)}
              className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] text-muted">PIN POS 6-Digit Baru</label>
            <input
              type="password"
              required
              inputMode="numeric"
              maxLength={6}
              value={newPosPin}
              onChange={(e) => setNewPosPin(e.target.value.replace(/\D/g, ""))}
              placeholder="Contoh: 482910"
              className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 font-mono text-xs text-ink"
            />
          </div>
          <button
            type="submit"
            disabled={isPending || newPosPin.length !== 6}
            className="inline-flex min-h-9 items-center rounded-lg border border-line-strong bg-bg px-4 text-xs font-semibold text-ink hover:border-accent disabled:opacity-50"
          >
            Rotasi PIN POS
          </button>
        </form>

        {/* 4. Tenant Admin Online PIN (Change vs Reset with 24h Cooling Period) */}
        {user.is_tenant_admin ? (
          <form onSubmit={handleOnlinePinSubmit} className="space-y-3 rounded-2xl border border-line bg-surface p-5">
            <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-ink">
              <KeyRound className="size-4 text-warning" aria-hidden />
              <span>PIN Online Tenant Admin (6–8 Digit)</span>
            </h2>

            {tenant?.is_pin_cooling_active ? (
              <div className="flex items-start gap-2 rounded-xl border border-warning/40 bg-tint-peach p-3 text-xs text-[var(--tint-ink-peach)]">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span>
                  24-Hour High-Risk Cooling Period aktif hingga{" "}
                  {tenant.pin_cooling_ends_at ? new Date(tenant.pin_cooling_ends_at).toLocaleString("id-ID") : "—"}.
                </span>
              </div>
            ) : null}

            <div className="flex gap-2 text-xs">
              <button
                type="button"
                onClick={() => setPinMode("change")}
                className={`rounded-lg px-3 py-1.5 font-medium ${
                  pinMode === "change" ? "bg-accent-soft text-ink" : "bg-bg text-muted"
                }`}
              >
                Ubah (Tanpa Cooling)
              </button>
              <button
                type="button"
                onClick={() => setPinMode("reset")}
                className={`rounded-lg px-3 py-1.5 font-medium ${
                  pinMode === "reset" ? "bg-tint-peach text-[var(--tint-ink-peach)]" : "bg-bg text-muted"
                }`}
              >
                Reset PIN (Aktifkan Cooling 24j)
              </button>
            </div>

            {pinMode === "change" ? (
              <div>
                <label className="mb-1 block text-[11px] text-muted">PIN Online Saat Ini</label>
                <input
                  type="password"
                  required
                  inputMode="numeric"
                  maxLength={8}
                  value={currentOnlinePin}
                  onChange={(e) => setCurrentOnlinePin(e.target.value.replace(/\D/g, ""))}
                  className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 font-mono text-xs text-ink"
                />
              </div>
            ) : (
              <div>
                <label className="mb-1 block text-[11px] text-muted">
                  Kata Sandi Akun (memicu masa tenang 24 jam &amp; notifikasi Auditor Email)
                </label>
                <input
                  type="password"
                  required
                  value={onlinePinPassword}
                  onChange={(e) => setOnlinePinPassword(e.target.value)}
                  className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
                />
              </div>
            )}

            <div>
              <label className="mb-1 block text-[11px] text-muted">PIN Online Baru (6–8 digit)</label>
              <input
                type="password"
                required
                inputMode="numeric"
                maxLength={8}
                value={newOnlinePin}
                onChange={(e) => setNewOnlinePin(e.target.value.replace(/\D/g, ""))}
                placeholder="Contoh: 739154"
                className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 font-mono text-xs text-ink"
              />
            </div>

            <button
              type="submit"
              disabled={isPending || newOnlinePin.length < 6}
              className="inline-flex min-h-9 items-center rounded-lg bg-[var(--cta-bg)] px-4 text-xs font-semibold text-[var(--cta-ink)] disabled:opacity-50"
            >
              {pinMode === "reset" ? "Reset PIN & Aktifkan Cooling 24j" : "Simpan PIN Online Baru"}
            </button>
          </form>
        ) : null}
      </div>
    </div>
  );
}

