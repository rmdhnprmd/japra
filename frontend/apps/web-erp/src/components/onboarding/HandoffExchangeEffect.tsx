"use client";

import { useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { exchangeHandoffTicket } from "@/lib/auth/apiAuthClient";

interface HandoffExchangeEffectProps {
  onExchanged: () => void;
}

export function HandoffExchangeEffect({ onExchanged }: HandoffExchangeEffectProps) {
  const searchParams = useSearchParams();
  const handoffCode = searchParams.get("handoff_code");

  useEffect(() => {
    if (!handoffCode) return;
    let active = true;

    void (async () => {
      await exchangeHandoffTicket(handoffCode, "onboarding_handoff");
      if (typeof window !== "undefined") {
        window.history.replaceState({}, "", window.location.pathname);
      }
      if (active) {
        onExchanged();
      }
    })();

    return () => {
      active = false;
    };
  }, [handoffCode, onExchanged]);

  return null;
}

