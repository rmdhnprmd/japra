"use client";

import { Fingerprint, KeyRound, Smartphone } from "lucide-react";
import type { MfaMethod } from "@/lib/auth/types";
import { SegmentedTabs, type SegmentedTabOption } from "../primitives/SegmentedTabs";

interface MfaMethodTabsProps {
  ariaLabel: string;
  value: MfaMethod;
  onChange: (method: MfaMethod) => void;
  size?: "sm" | "md";
  passkeyIcon?: "key" | "fingerprint";
}

const CHALLENGE_TABS: ReadonlyArray<SegmentedTabOption<MfaMethod>> = [
  {
    id: "totp",
    label: "Authenticator (TOTP)",
    icon: <Smartphone className="size-3.5" aria-hidden />,
  },
  {
    id: "passkey",
    label: "Passkey / FIDO2",
    icon: <KeyRound className="size-3.5" aria-hidden />,
  },
];

const SETUP_TABS: ReadonlyArray<SegmentedTabOption<MfaMethod>> = [
  {
    id: "totp",
    label: "Authenticator (TOTP)",
    icon: <Smartphone className="size-3.5" aria-hidden />,
  },
  {
    id: "passkey",
    label: "Passkey / FIDO2",
    icon: <Fingerprint className="size-3.5" aria-hidden />,
  },
];

/** Shared TOTP vs Passkey/FIDO2 method switcher for 2FA challenge and setup flows. */
export function MfaMethodTabs({
  ariaLabel,
  value,
  onChange,
  size = "md",
  passkeyIcon = "key",
}: MfaMethodTabsProps) {
  return (
    <SegmentedTabs
      ariaLabel={ariaLabel}
      value={value}
      options={passkeyIcon === "fingerprint" ? SETUP_TABS : CHALLENGE_TABS}
      onChange={onChange}
      size={size}
    />
  );
}
