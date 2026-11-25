"use client";

import type { ControlsOverviewDto } from "@japra/api-contract";
import { Clock, MailCheck } from "lucide-react";
import { useState, useTransition } from "react";
import { formatDateTimeId } from "@/lib/workspace/formatters";
import {
  cancelAuditorEmailRotation,
  registerOrRotateAuditorEmail,
  verifyAuditorEmailCode,
} from "@/lib/workspace/workspaceClient";

interface AuditorEmailCardProps {
  tenant: ControlsOverviewDto["tenant"];
  onBeforeAction: () => void;
  onError: (data: unknown, fallback: string) => void;
  onSuccess: (message: string) => Promise<void> | void;
}

export function AuditorEmailCard({
  tenant,
  onBeforeAction,
  onError,
  onSuccess,
}: AuditorEmailCardProps) {
  const [isPending, startTransition] = useTransition();
  const [auditorInput, setAuditorInput] = useState("");
  const [auditorPin, setAuditorPin] = useState("");
  const [verifyCode, setVerifyCode] = useState("");
  const [devCodeHint, setDevCodeHint] = useState<string | null>(null);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    onBeforeAction();
    setDevCodeHint(null);
    startTransition(async () => {
      const res = await registerOrRotateAuditorEmail({
        auditor_email: auditorInput.trim(),
        online_pin: auditorPin.trim() || undefined,
      });
      if (!res.ok) {
        onError(res.data, "Gagal menyimpan Auditor Email.");
        return;
      }
      if (typeof res.data.dev_verification_code === "string") {
        setDevCodeHint(res.data.dev_verification_code);
      }
      setAuditorPin("");
      await onSuccess(String(res.data.message ?? "Auditor Email diperbarui."));
    });
  }

  function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    onBeforeAction();
    startTransition(async () => {
      const res = await verifyAuditorEmailCode(verifyCode.trim());
      if (!res.ok) {
        onError(res.data, "Kode verifikasi tidak valid.");
        return;
      }
      setVerifyCode("");
      setDevCodeHint(null);
      await onSuccess("Auditor Email berhasil diverifikasi dan kini aktif sebagai pengawas independen.");
    });
  }

  function handleCancelRotation() {
    onBeforeAction();
    startTransition(async () => {
      const res = await cancelAuditorEmailRotation();
      if (!res.ok) {
        onError(res.data, "Gagal membatalkan rotasi Auditor Email.");
        return;
      }
      await onSuccess("Rotasi Auditor Email 72 jam dibatalkan. Alamat pengawas lama tetap aktif.");
    });
  }

  return (
    <section className="space-y-4 rounded-2xl border border-line bg-surface p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-display text-base font-semibold text-ink">
            <MailCheck className="size-4 text-accent" aria-hidden />
            <span>Secondary Oversight / Auditor Email</span>
          </h2>
          <p className="mt-1 text-xs text-muted">
            Wajib berbeda dari email Tenant Admin. Menerima alert prioritas tinggi atas pelonggaran batas,
            override, dan pembukaan periode. Rotasi alamat terverifikasi dilindungi tunda keamanan 72 jam.
          </p>
        </div>
        <span
          className={`rounded-full px-2.5 py-1 font-mono text-[10.5px] font-semibold ${
            tenant.auditor_email_status === "VERIFIED"
              ? "bg-tint-mint text-[var(--tint-ink-mint)]"
              : tenant.auditor_email_status === "ROTATION_PENDING"
                ? "bg-tint-peach text-[var(--tint-ink-peach)]"
                : "bg-surface-2 text-muted"
          }`}
        >
          {tenant.auditor_email_status}
        </span>
      </div>

      <div className="rounded-xl border border-line bg-surface-2 p-3 text-xs">
        <p className="text-muted">
          Email Aktif:{" "}
          <span className="font-mono font-semibold text-ink">
            {tenant.auditor_email ?? "Belum terdaftar"}
          </span>
        </p>
        {tenant.auditor_pending_email ? (
          <div className="mt-2 space-y-1 border-t border-line pt-2 text-[11.5px]">
            <p className="flex items-center gap-1.5 font-semibold text-[var(--tint-ink-peach)]">
              <Clock className="size-3.5" aria-hidden />
              <span>Rotasi 72 Jam Menuju: {tenant.auditor_pending_email}</span>
            </p>
            <p className="text-muted">
              Efektif otomatis: {formatDateTimeId(tenant.auditor_rotation_effective_at)}
            </p>
            <button
              type="button"
              disabled={isPending}
              onClick={handleCancelRotation}
              className="mt-1 inline-flex min-h-8 items-center rounded-lg border border-line bg-surface px-2.5 text-[11px] font-semibold text-ink hover:bg-surface-3"
            >
              Batalkan Rotasi
            </button>
          </div>
        ) : null}
      </div>

      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label className="block text-[11.5px] font-medium text-ink">
            {tenant.auditor_email_status === "VERIFIED"
              ? "Ganti / Rotasi Alamat Auditor Email (Tunda 72 Jam)"
              : "Alamat Auditor Email Independen"}
          </label>
          <input
            type="email"
            required
            value={auditorInput}
            onChange={(e) => setAuditorInput(e.target.value)}
            placeholder="auditor@kap-eksternal.co.id"
            className="mt-1 w-full rounded-lg border border-line bg-surface px-3 py-2 text-xs text-ink outline-none focus:border-accent"
          />
        </div>

        {tenant.auditor_email_status === "VERIFIED" ||
        tenant.auditor_email_status === "ROTATION_PENDING" ? (
          <div>
            <label className="block text-[11.5px] font-medium text-ink">
              PIN Online Tenant Admin (6-8 digit, wajib untuk rotasi)
            </label>
            <input
              type="password"
              inputMode="numeric"
              value={auditorPin}
              onChange={(e) => setAuditorPin(e.target.value)}
              placeholder="••••••"
              className="mt-1 w-full rounded-lg border border-line bg-surface px-3 py-2 font-mono text-xs text-ink outline-none focus:border-accent"
            />
          </div>
        ) : null}

        <button
          type="submit"
          disabled={isPending}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-accent px-3.5 text-xs font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
        >
          {tenant.auditor_email_status === "VERIFIED"
            ? "Ajukan Rotasi (72 Jam)"
            : "Daftarkan & Kirim Kode Verifikasi"}
        </button>
      </form>

      {tenant.auditor_email_status === "PENDING_VERIFICATION" ||
      tenant.auditor_email_status === "ROTATION_PENDING" ? (
        <form onSubmit={handleVerify} className="space-y-2 border-t border-line pt-3">
          <label className="block text-[11.5px] font-medium text-ink">
            Verifikasi Kode 6 Digit{" "}
            {devCodeHint ? <span className="font-mono text-accent">(Dev code: {devCodeHint})</span> : null}
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              required
              value={verifyCode}
              onChange={(e) => setVerifyCode(e.target.value)}
              placeholder="123456"
              className="w-36 rounded-lg border border-line bg-surface px-3 py-2 font-mono text-xs text-ink outline-none focus:border-accent"
            />
            <button
              type="submit"
              disabled={isPending}
              className="inline-flex min-h-9 items-center rounded-lg border border-positive/40 bg-tint-mint px-3 text-xs font-semibold text-[var(--tint-ink-mint)] hover:opacity-90"
            >
              Verifikasi Sekarang
            </button>
          </div>
        </form>
      ) : null}
    </section>
  );
}
