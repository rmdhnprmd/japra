"use client";

import { useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { exchangeHandoffTicket } from "@/lib/auth/apiAuthClient";
import type { AuthOutcome } from "@/lib/auth/types";

interface HandoffExchangeEffectProps {
  onExchanged: () => void;
  onError?: (message: string) => void;
}

// Deduplicate single-use handoff exchanges across React Strict Mode double-mounts.
const handoffExchangePromises = new Map<string, Promise<AuthOutcome>>();

function exchangeHandoffOnce(handoffCode: string): Promise<AuthOutcome> {
  const existing = handoffExchangePromises.get(handoffCode);
  if (existing) {
    return existing;
  }

  if (handoffExchangePromises.size >= 20) {
    handoffExchangePromises.clear();
  }

  const promise = exchangeHandoffTicket(handoffCode, "onboarding_handoff");
  handoffExchangePromises.set(handoffCode, promise);
  return promise;
}

export function HandoffExchangeEffect({ onExchanged, onError }: HandoffExchangeEffectProps) {
  const searchParams = useSearchParams();
  const handoffCode = searchParams.get("handoff_code");

  useEffect(() => {
    if (!handoffCode) return;
    let active = true;

    void (async () => {
      const outcome = await exchangeHandoffOnce(handoffCode);
      if (typeof window !== "undefined") {
        window.history.replaceState({}, "", window.location.pathname);
      }
      if (!active) return;

      if (outcome.status === "authenticated") {
        onExchanged();
      } else if (outcome.status === "error") {
        onError?.(outcome.error.message);
      }
    })();

    return () => {
      active = false;
    };
  }, [handoffCode, onError, onExchanged]);

  return null;
}

