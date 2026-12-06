"use client";

import { usePosSession } from "@/lib/pos/PosSessionContext";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

interface UsePosLoginSessionGuardOptions {
  /** Keeps the login/MFA/pairing form visible once an interactive auth transition starts. */
  hasActiveLoginTransition: boolean;
}

/**
 * Probes an existing POS terminal session on `/login` and redirects to `/pos/register`
 * unless explicit `?switch`/`?reauth`, idle lock, unpaired state, or sync error requires the login UI.
 */
export function usePosLoginSessionGuard({
  hasActiveLoginTransition,
}: UsePosLoginSessionGuardOptions) {
  const router = useRouter();
  const { ready, bootstrap, isIdleLocked, isOnline, syncBannerError, refreshBootstrap } =
    usePosSession();

  const [probeState, setProbeState] = useState<"pending" | "show_form">("pending");
  const refreshBootstrapRef = useRef(refreshBootstrap);

  useEffect(() => {
    refreshBootstrapRef.current = refreshBootstrap;
  }, [refreshBootstrap]);

  const hasBootstrap = Boolean(bootstrap);
  const showLoginForm =
    probeState === "show_form" ||
    hasActiveLoginTransition ||
    (ready && (!hasBootstrap || isIdleLocked || Boolean(syncBannerError)));

  useEffect(() => {
    if (showLoginForm || !ready) return;

    let cancelled = false;

    void Promise.resolve()
      .then(async () => {
        const search =
          typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
        if (search?.has("switch") || search?.has("reauth")) {
          if (!cancelled) setProbeState("show_form");
          return;
        }

        if (!isOnline) {
          router.replace("/pos/register");
          return;
        }

        const res = await refreshBootstrapRef.current();
        if (cancelled) return;
        if (res.ok || res.offline) {
          router.replace("/pos/register");
          return;
        }
        setProbeState("show_form");
      })
      .catch(() => {
        if (!cancelled) {
          setProbeState("show_form");
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isOnline, ready, router, showLoginForm]);

  return { showLoginForm };
}
