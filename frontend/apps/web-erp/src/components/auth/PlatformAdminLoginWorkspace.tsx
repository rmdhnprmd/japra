"use client";

import { useState, useTransition } from "react";
import { AlertTriangle, CheckCircle2, Lock, ShieldCheck } from "lucide-react";
import {
  type PlatformLoginChallenge,
  signInPlatformAdmin,
  verifyPlatformMfa,
} from "@/lib/auth/apiAuthClient";

/**
 * Isolated Super Admin Platform Console Login (admin.japra.com/login).
 * Zero public registration, 100% mandatory 2FA, japra_admin_session (SameSite=Strict, 15m idle).
 */
export function PlatformAdminLoginWorkspace() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mfaCode, setMfaCode] = useState("");
  const [isBackupCode, setIsBackupCode] = useState(false);
  const [challenge, setChallenge] = useState<PlatformLoginChallenge | null>(null);
  const [authenticatedInfo, setAuthenticatedInfo] = useState<{
    email: string;
    platformRole: string;
    destinationPath: string;
  } | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleCredentialSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMessage(null);

    startTransition(async () => {
      const result = await signInPlatformAdmin(email, password);
      if (!result.ok) {
        setErrorMessage(`[${result.code}] ${result.message}`);
        return;
      }
      setChallenge(result.challenge);
    });
  }

  function handleMfaSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMessage(null);

    startTransition(async () => {
      const result = await verifyPlatformMfa(mfaCode, isBackupCode);
      if (!result.ok) {
        setErrorMessage(`[${result.code}] ${result.message}`);
        return;
      }
      setAuthenticatedInfo({
        email: result.email,
        platformRole: result.platformRole,
        destinationPath: result.destinationPath,
      });
    });
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-bg px-4 py-12">
      <div className="w-full max-w-md space-y-5 rounded-2xl border border-line bg-surface p-7 shadow-[var(--shadow-glass)]">
        <div className="flex items-center justify-between gap-3 border-b border-line pb-4">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex size-9 items-center justify-center rounded-lg bg-ink text-bg">
              <ShieldCheck className="size-5" aria-hidden />
            </span>
            <div>
              <h1 className="font-display text-lg font-semibold text-ink">
                Japra Platform Console
              </h1>
              <p className="font-mono text-[11px] text-muted">
                admin.japra.com · Isolated Internal Access
              </p>
            </div>
          </div>
          <span className="rounded-full border border-line-strong px-2.5 py-0.5 font-mono text-[10px] font-semibold text-muted">
            2FA MANDATORY
          </span>
        </div>

        {errorMessage ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-700 dark:text-red-300"
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>{errorMessage}</span>
          </div>
        ) : null}

        {authenticatedInfo ? (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="size-4" aria-hidden />
              <span>Platform Session Established</span>
            </div>
            <dl className="space-y-2 rounded-lg border border-line bg-bg/60 p-3.5 text-xs">
              <div className="flex justify-between">
                <dt className="text-muted">Operator</dt>
                <dd className="font-mono text-ink">{authenticatedInfo.email}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">Platform Role</dt>
                <dd className="font-mono font-semibold text-ink">{authenticatedInfo.platformRole}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">Cookie</dt>
                <dd className="font-mono text-accent">japra_admin_session (SameSite=Strict)</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">Idle Lock</dt>
                <dd className="font-mono text-ink">15 minutes</dd>
              </div>
            </dl>
          </div>
        ) : challenge ? (
          <form onSubmit={handleMfaSubmit} className="space-y-4">
            <div className="rounded-lg border border-line bg-bg/60 p-3 text-xs">
              <p className="font-medium text-ink">
                {challenge.fullName} ({challenge.platformRole})
              </p>
              <p className="mt-0.5 font-mono text-[11px] text-muted">{challenge.email}</p>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="platform-mfa" className="block text-xs font-medium text-ink">
                {isBackupCode ? "Backup Recovery Code" : "6-Digit Authenticator Code (TOTP)"}
              </label>
              <input
                id="platform-mfa"
                type="text"
                required
                value={mfaCode}
                onChange={(e) => setMfaCode(e.target.value)}
                placeholder={isBackupCode ? "JPR-XXXX-XXXX" : "000000"}
                className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2.5 font-mono text-sm text-ink outline-none focus:border-accent"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-muted">
              <input
                type="checkbox"
                checked={isBackupCode}
                onChange={(e) => setIsBackupCode(e.target.checked)}
              />
              <span>Use backup recovery code</span>
            </label>

            <button
              type="submit"
              disabled={isPending}
              className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-[var(--cta-bg)] px-4 text-sm font-semibold text-[var(--cta-ink)] transition-colors hover:bg-[var(--cta-hover)] disabled:opacity-60"
            >
              <Lock className="size-4" aria-hidden />
              <span>{isPending ? "Verifying..." : "Verify 2FA & Enter Console"}</span>
            </button>
          </form>
        ) : (
          <form onSubmit={handleCredentialSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="platform-email" className="block text-xs font-medium text-ink">
                Corporate Email (@japra.com / @japra.id)
              </label>
              <input
                id="platform-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ops@japra.com"
                className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2.5 text-sm text-ink outline-none focus:border-accent"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="platform-password" className="block text-xs font-medium text-ink">
                Master Password
              </label>
              <input
                id="platform-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2.5 text-sm text-ink outline-none focus:border-accent"
              />
            </div>

            <button
              type="submit"
              disabled={isPending}
              className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-[var(--cta-bg)] px-4 text-sm font-semibold text-[var(--cta-ink)] transition-colors hover:bg-[var(--cta-hover)] disabled:opacity-60"
            >
              <ShieldCheck className="size-4" aria-hidden />
              <span>{isPending ? "Checking Credentials..." : "Continue to 2FA Verification"}</span>
            </button>

            <p className="text-center font-mono text-[11px] text-muted">
              No public registration · Host-Only cookie · 15-min idle timeout
            </p>
          </form>
        )}
      </div>
    </main>
  );
}

