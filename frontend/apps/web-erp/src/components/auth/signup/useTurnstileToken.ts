"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type TurnstileStatus = "verifying" | "verified" | "error";

interface CloudflareTurnstileApi {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string;
      theme?: "auto" | "light" | "dark";
      callback?: (token: string) => void;
      "error-callback"?: () => void;
      "expired-callback"?: () => void;
    },
  ) => string;
  remove?: (widgetId: string) => void;
}

declare global {
  interface Window {
    turnstile?: CloudflareTurnstileApi;
  }
}

export const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() ?? "";
const TURNSTILE_SCRIPT_ID = "japra-cf-turnstile-script";

export function useTurnstileToken(onTokenChange: (token: string | null) => void) {
  const [status, setStatus] = useState<TurnstileStatus>("verifying");
  const [attempt, setAttempt] = useState(0);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);

  const retry = useCallback(() => {
    onTokenChange(null);
    setStatus("verifying");
    setAttempt((prev) => prev + 1);
  }, [onTokenChange]);

  useEffect(() => {
    let active = true;

    if (!TURNSTILE_SITE_KEY) {
      const timer = window.setTimeout(() => {
        if (!active) return;
        setStatus("verified");
        onTokenChange("dev_turnstile_non_interactive_ok");
      }, 320);

      return () => {
        active = false;
        window.clearTimeout(timer);
      };
    }

    const cleanupWidget = () => {
      if (widgetIdRef.current && window.turnstile?.remove) {
        window.turnstile.remove(widgetIdRef.current);
        widgetIdRef.current = null;
      }
    };

    const mountWidget = () => {
      if (!active || !containerRef.current || !window.turnstile) return;
      cleanupWidget();

      widgetIdRef.current = window.turnstile.render(containerRef.current, {
        sitekey: TURNSTILE_SITE_KEY,
        theme: "auto",
        callback: (token: string) => {
          if (!active) return;
          setStatus("verified");
          onTokenChange(token);
        },
        "error-callback": () => {
          if (!active) return;
          setStatus("error");
          onTokenChange(null);
        },
        "expired-callback": () => {
          if (!active) return;
          setStatus("error");
          onTokenChange(null);
        },
      });
    };

    if (window.turnstile) {
      mountWidget();
      return () => {
        active = false;
        cleanupWidget();
      };
    }

    let script = document.getElementById(TURNSTILE_SCRIPT_ID) as HTMLScriptElement | null;
    if (!script) {
      script = document.createElement("script");
      script.id = TURNSTILE_SCRIPT_ID;
      script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }
    script.addEventListener("load", mountWidget);

    return () => {
      active = false;
      script?.removeEventListener("load", mountWidget);
      cleanupWidget();
    };
  }, [attempt, onTokenChange]);

  return { status, containerRef, retry };
}

