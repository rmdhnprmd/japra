"use client";

import { Lock, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { apiRequest } from "@/lib/apiClient";
import { extractApiErrorMessage } from "@/lib/workspace/client/helpers";

export function SupportHandoffClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const ticket = searchParams.get("ticket") ?? "";
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState("Validating one-time read-only support ticket...");

  useEffect(() => {
    if (!ticket) {
      return;
    }

    let cancelled = false;

    async function consumeTicket() {
      const res = await apiRequest<{
        status?: string;
        routing?: { redirect_path?: string };
      }>("/api/auth/exchange-support-handoff", {
        method: "POST",
        body: JSON.stringify({ ticket }),
      });

      if (cancelled) return;

      if (!res.ok) {
        setError(
          extractApiErrorMessage(
            res.data,
            "Support handoff ticket is invalid, expired, revoked, or has already been used.",
            res.status,
          ),
        );
        return;
      }

      setStatusMessage("Read-only support session activated. Redirecting to workspace...");
      const nextPath = res.data.routing?.redirect_path || "/dashboard";
      router.replace(nextPath);
    }

    void consumeTicket();

    return () => {
      cancelled = true;
    };
  }, [router, ticket]);

  const effectiveError = !ticket ? "Missing support handoff ticket in URL." : error;

  return (
    <div className="flex min-h-svh items-center justify-center bg-canvas p-6">
      <div className="w-full max-w-md space-y-4 rounded-2xl border border-line bg-surface p-6 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-xl border border-line bg-surface-2">
            {effectiveError ? (
              <ShieldAlert className="size-5 text-danger" aria-hidden />
            ) : (
              <Lock className="size-5 text-accent" aria-hidden />
            )}
          </div>
          <div>
            <h1 className="font-display text-base font-semibold text-ink">
              Read-Only Support Impersonation
            </h1>
            <p className="text-xs text-muted">
              PostgreSQL SET LOCAL TRANSACTION READ ONLY
            </p>
          </div>
        </div>

        {effectiveError ? (
          <div className="space-y-3">
            <p className="rounded-xl border border-danger-border bg-danger-soft px-3.5 py-2.5 text-xs text-danger-ink">
              {effectiveError}
            </p>
            <Link
              href="/login"
              className="inline-flex h-9 items-center justify-center rounded-lg border border-line-strong bg-surface px-4 text-xs font-medium text-ink hover:bg-surface-2"
            >
              Back to Sign In
            </Link>
          </div>
        ) : (
          <p className="rounded-xl border border-line bg-surface-2/60 px-3.5 py-3 text-xs text-ink">
            {statusMessage}
          </p>
        )}
      </div>
    </div>
  );
}
