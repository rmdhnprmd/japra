"use client";

import { DevicePairingCard } from "@/components/pos/DevicePairingCard";
import { exchangePosHandoff, loginEmailToPos, loginStaffToPos } from "@/lib/pos/posApiClient";
import { usePosSession } from "@/lib/pos/PosSessionContext";
import { KeyRound, UserCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

export default function PosLoginPage() {
  const router = useRouter();
  const pos = usePosSession();
  const [mode, setMode] = useState<"staff" | "email">("staff");
  const [tenantSlug, setTenantSlug] = useState("");
  const [staffId, setStaffId] = useState("");
  const [credMode, setCredMode] = useState<"pos_pin" | "password">("pos_pin");
  const [credential, setCredential] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [authInfo, setAuthInfo] = useState<{ isTrial: boolean; isTa: boolean } | null>(null);

  async function handleStaffLogin(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await loginStaffToPos({
      tenant_slug: tenantSlug.trim(),
      staff_id: staffId.trim(),
      credential_mode: credMode,
      credential: credential.trim(),
    });
    setBusy(false);

    if (!res.ok) {
      setError(String(res.data.message ?? res.data.error ?? "Login Staff ID gagal."));
      return;
    }

    const routing = (res.data.routing ?? {}) as {
      tenant_status?: string;
      is_tenant_admin?: boolean;
      handoff_code?: string;
    };

    if (pos.credentials.deviceId) {
      if (routing.handoff_code) {
        const ex = await exchangePosHandoff({
          handoff_code: routing.handoff_code,
          device_id: pos.credentials.deviceId,
          sandbox_preview: routing.tenant_status === "TRIAL",
        });
        if (ex.ok && ex.data.device_id) {
          await pos.setCredentialsAndReload(
            ex.data.device_id,
            ex.data.device_bearer_token ?? ex.data.device_token ?? pos.credentials.deviceToken,
          );
          router.push("/pos/register");
          return;
        }
      } else {
        await pos.refreshBootstrap();
        router.push("/pos/register");
        return;
      }
    }

    setAuthInfo({ isTrial: routing.tenant_status === "TRIAL", isTa: Boolean(routing.is_tenant_admin) });
  }

  async function handleEmailLogin(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await loginEmailToPos({ email: email.trim(), password });
    setBusy(false);

    if (!res.ok) {
      setError(String(res.data.message ?? res.data.error ?? "Login email gagal."));
      return;
    }

    if (pos.credentials.deviceId) {
      await pos.refreshBootstrap();
      router.push("/pos/register");
      return;
    }

    const routing = (res.data.routing ?? {}) as { tenant_status?: string; is_tenant_admin?: boolean };
    setAuthInfo({ isTrial: routing.tenant_status === "TRIAL", isTa: Boolean(routing.is_tenant_admin ?? true) });
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--pos-bg)] p-4">
      {authInfo ? (
        <DevicePairingCard
          isTrial={authInfo.isTrial}
          isTa={authInfo.isTa}
          onPaired={async (deviceId, deviceToken) => {
            await pos.setCredentialsAndReload(deviceId, deviceToken);
            router.push("/pos/register");
          }}
        />
      ) : (
        <div className="w-full max-w-md rounded-2xl border border-[var(--pos-border)] bg-[var(--pos-surface)] p-6 shadow-2xl">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-xl bg-[var(--pos-surface-2)] text-[var(--pos-accent)]">
              <KeyRound className="size-5" aria-hidden />
            </div>
            <div>
              <h1 className="text-lg font-semibold text-[var(--pos-ink)]">Masuk Terminal POS JapraERP</h1>
              <p className="text-xs text-[var(--pos-muted)]">Gunakan Staff ID + PIN Kasir 6-digit atau Email Manajer.</p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl border border-[var(--pos-border)] bg-[var(--pos-bg)] p-1 text-xs">
            <button
              type="button"
              onClick={() => setMode("staff")}
              className={`h-9 rounded-lg font-medium ${mode === "staff" ? "bg-[var(--pos-accent)] text-[var(--pos-accent-ink)]" : "text-[var(--pos-muted)]"}`}
            >
              Staff ID Kasir
            </button>
            <button
              type="button"
              onClick={() => setMode("email")}
              className={`h-9 rounded-lg font-medium ${mode === "email" ? "bg-[var(--pos-accent)] text-[var(--pos-accent-ink)]" : "text-[var(--pos-muted)]"}`}
            >
              Email Manajer / TA
            </button>
          </div>

          {error ? (
            <p className="mt-4 rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
              {error}
            </p>
          ) : null}

          {mode === "staff" ? (
            <form onSubmit={handleStaffLogin} className="mt-4 space-y-3 text-xs">
              <input
                required
                placeholder="Slug Workspace (mis. kopinusantara)"
                value={tenantSlug}
                onChange={(e) => setTenantSlug(e.target.value)}
                className="h-11 w-full rounded-xl border border-[var(--pos-border-strong)] bg-[var(--pos-bg)] px-3 text-sm text-[var(--pos-ink)]"
              />
              <input
                required
                placeholder="Staff ID (mis. KSR-01)"
                value={staffId}
                onChange={(e) => setStaffId(e.target.value)}
                className="h-11 w-full rounded-xl border border-[var(--pos-border-strong)] bg-[var(--pos-bg)] px-3 font-mono text-sm text-[var(--pos-ink)]"
              />
              <select
                value={credMode}
                onChange={(e) => setCredMode(e.target.value as "pos_pin" | "password")}
                className="h-11 w-full rounded-xl border border-[var(--pos-border-strong)] bg-[var(--pos-bg)] px-3 text-sm text-[var(--pos-ink)]"
              >
                <option value="pos_pin">PIN POS (6 digit)</option>
                <option value="password">Kata Sandi</option>
              </select>
              <input
                required
                type="password"
                placeholder={credMode === "pos_pin" ? "6-digit PIN POS" : "Kata sandi akun"}
                value={credential}
                onChange={(e) => setCredential(e.target.value)}
                className="h-11 w-full rounded-xl border border-[var(--pos-border-strong)] bg-[var(--pos-bg)] px-3 font-mono text-sm text-[var(--pos-ink)]"
              />
              <button
                type="submit"
                disabled={busy}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--pos-accent)] text-sm font-semibold text-[var(--pos-accent-ink)] disabled:opacity-50"
              >
                <UserCheck className="size-4" aria-hidden />
                <span>Masuk Terminal Kasir</span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleEmailLogin} className="mt-4 space-y-3 text-xs">
              <input
                required
                type="email"
                placeholder="Email kerja Manajer / TA"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-11 w-full rounded-xl border border-[var(--pos-border-strong)] bg-[var(--pos-bg)] px-3 text-sm text-[var(--pos-ink)]"
              />
              <input
                required
                type="password"
                placeholder="Kata sandi"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="h-11 w-full rounded-xl border border-[var(--pos-border-strong)] bg-[var(--pos-bg)] px-3 text-sm text-[var(--pos-ink)]"
              />
              <button
                type="submit"
                disabled={busy}
                className="h-11 w-full rounded-xl bg-[var(--pos-accent)] text-sm font-semibold text-[var(--pos-accent-ink)] disabled:opacity-50"
              >
                Masuk sebagai Manajer / Admin
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
