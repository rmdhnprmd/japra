"use client";

import { useEffect, useRef, useState } from "react";
import { HelpCircle } from "lucide-react";

/** Isolated popover state so toggling help does not re-render the form or showcase panel. */
export function AuthHelpMenu() {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative hidden sm:block">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-[12.5px] text-muted transition-colors hover:bg-surface-2 hover:text-ink"
      >
        <HelpCircle className="size-3.5" aria-hidden />
        <span>Need help?</span>
      </button>

      {open ? (
        <div
          role="region"
          aria-label="Sign-in assistance"
          className="absolute top-11 right-0 z-30 w-80 rounded-xl border border-line bg-surface p-4 text-[12px] shadow-[var(--shadow-glass)]"
        >
          <p className="font-semibold text-ink">Portal &amp; Demo Credentials</p>
          <ul className="mt-2 space-y-1.5 text-muted">
            <li>
              <span className="font-mono text-ink">budi@kopinusantara.co.id</span> — triggers AUTH-03
              TOTP / Passkey challenge
            </li>
            <li>
              <span className="font-mono text-ink">trial@kopinusantara.co.id</span> — opens Trial
              Soft-Nudge 2FA setup
            </li>
            <li>
              <span className="font-mono text-ink">KASIR-01</span> on{" "}
              <span className="font-mono text-ink">kopi-nusantara</span> — POS handoff ticket
            </li>
            <li>
              <span className="font-mono text-ink">LOCKED-01</span> /{" "}
              <span className="font-mono text-ink">SUSPENDED-01</span> — error guards
            </li>
          </ul>
        </div>
      ) : null}
    </div>
  );
}

