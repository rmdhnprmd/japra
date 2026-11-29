"use client";

import { useCallback, useRef, useState } from "react";
import { HelpCircle } from "lucide-react";
import { useDismissibleLayer } from "@/components/shared/useDismissibleLayer";
import { AuthButton } from "../primitives/AuthButton";
import { AuthCard } from "../primitives/AuthCard";

export interface AuthHelpItem {
  highlight: string;
  description: string;
}

const DEFAULT_HELP_ITEMS: ReadonlyArray<AuthHelpItem> = [
  {
    highlight: "budi@kopinusantara.co.id",
    description: "triggers AUTH-03 TOTP / Passkey challenge",
  },
  {
    highlight: "trial@kopinusantara.co.id",
    description: "opens Trial Soft-Nudge 2FA setup",
  },
  {
    highlight: "KASIR-01 · kopi-nusantara",
    description: "POS handoff ticket",
  },
  {
    highlight: "LOCKED-01 / SUSPENDED-01",
    description: "error guards",
  },
];

interface AuthHelpMenuProps {
  title?: string;
  items?: ReadonlyArray<AuthHelpItem>;
}

/** Isolated popover state so toggling help does not re-render the form or showcase panel. */
export function AuthHelpMenu({
  title = "Portal & Demo Credentials",
  items = DEFAULT_HELP_ITEMS,
}: AuthHelpMenuProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const handleClose = useCallback(() => setOpen(false), []);

  useDismissibleLayer(open, containerRef, handleClose);

  return (
    <div ref={containerRef} className="relative hidden sm:block">
      <AuthButton
        variant="ghost"
        size="sm"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        className="gap-1.5 font-normal"
      >
        <HelpCircle className="size-3.5" aria-hidden />
        <span>Need help?</span>
      </AuthButton>

      {open ? (
        <AuthCard
          role="region"
          ariaLabel="Sign-in assistance"
          className="absolute top-11 right-0 z-30 w-80 p-4 text-[12px]"
        >
          <p className="font-semibold text-ink">{title}</p>
          <ul className="mt-2 space-y-1.5 text-muted">
            {items.map((item) => (
              <li key={item.highlight}>
                <span className="font-mono text-ink">{item.highlight}</span> — {item.description}
              </li>
            ))}
          </ul>
        </AuthCard>
      ) : null}
    </div>
  );
}
