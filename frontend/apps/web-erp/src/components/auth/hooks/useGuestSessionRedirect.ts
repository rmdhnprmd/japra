"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { isPreviewQueryActive } from "@/lib/auth/postLoginRouting";

interface UseGuestSessionRedirectOptions {
  /** Disables on-mount session probing (e.g. mock preview builds). */
  disabled?: boolean;
  /** Returns a destination href/path when a valid session exists, or null to show the login UI. */
  resolveDestination: () => Promise<string | null>;
  /** Executes navigation to a resolved destination. */
  onRedirect: (destination: string) => void;
}

/**
 * Probes for an existing authenticated session on guest auth routes and redirects away when valid,
 * honoring `?preview=1` and guarding against stale outcomes after user interaction.
 */
export function useGuestSessionRedirect({
  disabled = false,
  resolveDestination,
  onRedirect,
}: UseGuestSessionRedirectOptions) {
  const [isCheckingSession, setIsCheckingSession] = useState(() => !disabled);
  const [isRedirecting, setIsRedirecting] = useState(false);

  const probeEpochRef = useRef(0);
  const resolveRef = useRef(resolveDestination);
  const onRedirectRef = useRef(onRedirect);

  useEffect(() => {
    resolveRef.current = resolveDestination;
    onRedirectRef.current = onRedirect;
  }, [resolveDestination, onRedirect]);

  const cancelSessionCheck = useCallback(() => {
    probeEpochRef.current += 1;
    setIsCheckingSession(false);
    setIsRedirecting(false);
  }, []);

  const redirectTo = useCallback((destination: string) => {
    setIsRedirecting(true);
    onRedirectRef.current(destination);
  }, []);

  useEffect(() => {
    if (disabled) return;

    let active = true;
    const checkEpoch = probeEpochRef.current;

    void Promise.resolve()
      .then(async () => {
        if (isPreviewQueryActive()) {
          if (active && checkEpoch === probeEpochRef.current) {
            setIsCheckingSession(false);
          }
          return;
        }

        const destination = await resolveRef.current();
        if (!active || checkEpoch !== probeEpochRef.current) return;

        if (destination) {
          setIsRedirecting(true);
          onRedirectRef.current(destination);
          return;
        }

        if (active && checkEpoch === probeEpochRef.current) {
          setIsCheckingSession(false);
        }
      })
      .catch(() => {
        if (active && checkEpoch === probeEpochRef.current) {
          setIsCheckingSession(false);
        }
      });

    return () => {
      active = false;
    };
  }, [disabled]);

  return {
    isCheckingSession,
    isRedirecting,
    cancelSessionCheck,
    redirectTo,
  };
}
